import SwiftUI

struct ContentView: View {
    @Environment(CdeClient.self) private var client
    @State private var showSettings = false

    var body: some View {
        if !client.isPaired {
            PairingView()
        } else {
            TabView {
                TodayView(showSettings: $showSettings)
                    .tabItem { Label("Today", systemImage: "sun.max") }
                IdeasView()
                    .tabItem { Label("Ideas", systemImage: "lightbulb") }
                BoardView()
                    .tabItem { Label("Board", systemImage: "rectangle.stack") }
                AgentView()
                    .tabItem { Label("Agent", systemImage: "sparkles") }
            }
            .sheet(isPresented: $showSettings) {
                SettingsSheet()
            }
        }
    }
}
