import SwiftUI

@main
struct CDEApp: App {
    @State private var client = CdeClient()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(client)
                .onChange(of: scenePhase) { _, phase in
                    if phase == .active, client.isPaired {
                        client.startSync()
                    }
                }
        }
    }
}
