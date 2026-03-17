import {
  createWorkloadClient,
  InitParams,
  NotificationType,
} from "@ms-fabric/workload-client";

export async function initialize(params: InitParams) {
  console.log("🚀 SkyNav Worker initialization started with params:", params);

  const workloadClient = createWorkloadClient();
  console.log("✅ WorkloadClient created successfully");

  workloadClient.action.onAction(async function ({ action, data }) {
    console.log(`🎯 Worker Action received: ${action}`, data);

    switch (action) {
      case "item.onCreationSuccess": {
        const itemData = data as {
          item: { objectId: string; itemType: string };
        };
        console.log("✅ Item created successfully:", itemData.item);

        // Navigate to the editor
        workloadClient.page
          .open({
            workloadName: "Org.SkyNavAgent",
            route: `/skynav-dashboard/${itemData.item.objectId}` as any,
          })
          .catch((err: any) => console.error("Navigation error:", err));
        return { succeeded: true };
      }

      case "item.onCreationFailure": {
        const failureData = data as {
          errorCode?: string;
          resultCode?: string;
        };
        console.error("❌ Item creation failed:", failureData);

        await workloadClient.notification.open({
          title: "Error creating SkyNav Dashboard",
          notificationType: NotificationType.Error,
          message: `Failed to create item. Error: ${failureData.errorCode || "Unknown"}`,
        });
        return;
      }

      case "getItemSettings": {
        const settingsData = data as {
          item: { objectId: string; itemType: string };
        };
        return [
          {
            name: "about",
            displayName: "About",
            workloadSettingLocation: {
              workloadName: "Org.SkyNavAgent",
              route: `/skynav-dashboard-about/${settingsData.item.objectId}` as any,
            },
          },
        ];
      }

      default:
        console.warn("Unknown worker action:", action);
        return {};
    }
  });

  console.log("✅ SkyNav Worker initialized successfully");
}
