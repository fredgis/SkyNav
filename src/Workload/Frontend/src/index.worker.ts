import { workloadClient } from "@ms-fabric/workload-client";

// Initialize the workload SDK worker
workloadClient.initialize();

// Handle navigation events
workloadClient.navigation.onNavigate((event) => {
  console.log("Navigation event:", event);
  // Forward navigation to the main window
  if (event.path) {
    window.location.href = event.path;
  }
});

// Handle authentication events
workloadClient.auth.onAuthRequired(async () => {
  console.log("Auth required event triggered");
  try {
    const token = await workloadClient.auth.getAccessToken();
    return token ?? "";
  } catch (error) {
    console.error("Failed to get access token:", error);
    return "";
  }
});

// Handle item lifecycle events
workloadClient.item.onCreate((event) => {
  console.log("Item created:", event);
});

workloadClient.item.onUpdate((event) => {
  console.log("Item updated:", event);
});

workloadClient.item.onDelete((event) => {
  console.log("Item deleted:", event);
});

console.log("Fabric SDK worker initialized");
