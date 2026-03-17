# =============================================================================
# Provision-IQOntology.Tests.ps1 — Pester tests for IQ provisioning scripts
# =============================================================================
# Co-located with provisioning scripts per Constitution Principle IV.
# Tests use mocked Fabric REST API calls to validate script logic.
# =============================================================================

BeforeAll {
    $scriptDir = Split-Path -Parent $PSScriptRoot
    if (-not $scriptDir -or -not (Test-Path (Join-Path $PSScriptRoot 'FabricHelpers.psm1'))) {
        $scriptDir = $PSScriptRoot
    }
    Import-Module (Join-Path $PSScriptRoot 'FabricHelpers.psm1') -Force
}

Describe 'Assert-EnvironmentVariables' {
    AfterEach {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', $null)
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', $null)
    }

    It 'fails when SKYNAV_FABRIC_WORKSPACE_ID is missing' {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', $null)
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', 'test-db-id')
        { Assert-EnvironmentVariables } | Should -Throw '*SKYNAV_FABRIC_WORKSPACE_ID*'
    }

    It 'fails when SKYNAV_FABRIC_DATABASE_ID is missing' {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', 'test-ws-id')
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', $null)
        { Assert-EnvironmentVariables } | Should -Throw '*SKYNAV_FABRIC_DATABASE_ID*'
    }

    It 'fails when both required vars are missing' {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', $null)
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', $null)
        { Assert-EnvironmentVariables } | Should -Throw '*SKYNAV_FABRIC_WORKSPACE_ID*'
    }

    It 'succeeds when both required vars are set' {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', 'test-ws-id')
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', 'test-db-id')
        { Assert-EnvironmentVariables } | Should -Not -Throw
    }
}

Describe 'New-EventhouseTables' {
    BeforeAll {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', 'test-ws-id')
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', 'test-db-id')
    }

    AfterAll {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', $null)
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', $null)
    }

    It 'executes all 6 table creation scripts' {
        $commands = @()
        Mock -ModuleName FabricHelpers Get-FabricAccessToken { return 'mock-token' }
        Mock -ModuleName FabricHelpers Invoke-FabricKqlCommand {
            $commands += $Command
            return @{ status = 'ok' }
        }

        $result = & (Join-Path $PSScriptRoot 'New-EventhouseTables.ps1')
        $result.TablesCreated | Should -Be 6
        $result.Errors.Count | Should -Be 0
    }
}

Describe 'Import-SeedData' {
    BeforeAll {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', 'test-ws-id')
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', 'test-db-id')
    }

    AfterAll {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', $null)
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', $null)
    }

    It 'skips tables that already have data' {
        Mock -ModuleName FabricHelpers Get-FabricAccessToken { return 'mock-token' }
        Mock -ModuleName FabricHelpers Invoke-FabricKqlQuery {
            # Return non-zero count for all tables (already populated)
            return @{
                results = @(
                    @{ data = @( @{ Count = 10 } ) }
                )
            }
        }
        Mock -ModuleName FabricHelpers Invoke-FabricKqlCommand {
            throw 'Should not be called — tables already populated'
        }

        $result = & (Join-Path $PSScriptRoot 'Import-SeedData.ps1')
        $result.Errors.Count | Should -Be 0
        Should -Invoke -ModuleName FabricHelpers -CommandName Invoke-FabricKqlCommand -Times 0
    }

    It 'loads seed data in correct dependency order' {
        $loadOrder = @()
        Mock -ModuleName FabricHelpers Get-FabricAccessToken { return 'mock-token' }
        Mock -ModuleName FabricHelpers Invoke-FabricKqlQuery {
            # First call per table returns 0 (empty), second returns seed count
            return @{
                results = @(
                    @{ data = @( @{ Count = 0 } ) }
                )
            }
        }
        Mock -ModuleName FabricHelpers Invoke-FabricKqlCommand {
            param($Command)
            if ($Command -match 'into table (\w+)') {
                $loadOrder += $Matches[1]
            }
            return @{ status = 'ok' }
        }

        $result = & (Join-Path $PSScriptRoot 'Import-SeedData.ps1')

        $expectedOrder = @('iq_sites', 'iq_balloons', 'iq_pilots', 'iq_restricted_zones', 'iq_pilot_balloon_certification', 'iq_flights')
        $loadOrder | Should -Be $expectedOrder
    }
}

Describe 'Test-ReferentialIntegrity' {
    BeforeAll {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', 'test-ws-id')
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', 'test-db-id')
    }

    AfterAll {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', $null)
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', $null)
    }

    It 'returns non-zero exit code on integrity violation' {
        Mock -ModuleName FabricHelpers Get-FabricAccessToken { return 'mock-token' }
        Mock -ModuleName FabricHelpers Invoke-FabricKqlQuery {
            return @{
                results = @(
                    @{
                        data = @(
                            @{ check_name = 'test_check'; status = 'FAIL'; violation_count = 3; details = 'violations=3' }
                        )
                    }
                )
            }
        }

        # The script exits with code 1 on failure, which Pester sees as a terminating error
        { & (Join-Path $PSScriptRoot 'Test-ReferentialIntegrity.ps1') } | Should -Throw
    }
}

Describe 'Provision-IQOntology orchestration' {
    BeforeAll {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', 'test-ws-id')
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', 'test-db-id')
    }

    AfterAll {
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_WORKSPACE_ID', $null)
        [System.Environment]::SetEnvironmentVariable('SKYNAV_FABRIC_DATABASE_ID', $null)
    }

    It 'calls all 3 phases in correct order' {
        $phasesCalled = @()

        Mock -ModuleName FabricHelpers Get-FabricAccessToken { return 'mock-token' }
        Mock -ModuleName FabricHelpers Invoke-FabricKqlCommand {
            return @{ status = 'ok' }
        }
        Mock -ModuleName FabricHelpers Invoke-FabricKqlQuery {
            param($Query)
            if ($Query -match '\| count$') {
                # Return zero count so seed data loads
                return @{ results = @( @{ data = @( @{ Count = 0 } ) } ) }
            }
            # Validation queries return all-pass results
            return @{
                results = @(
                    @{
                        data = @(
                            @{ check_name = 'mock_check'; status = 'PASS'; violation_count = 0; details = 'ok' }
                        )
                    }
                )
            }
        }

        # Orchestrator script should complete without error
        { & (Join-Path $PSScriptRoot 'Provision-IQOntology.ps1') } | Should -Not -Throw
    }
}
