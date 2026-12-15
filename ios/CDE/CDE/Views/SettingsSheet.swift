import SwiftUI

struct SettingsSheet: View {
    @Environment(CdeClient.self) private var client
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("Paired Mac") {
                    LabeledContent("Studio", value: client.db.settings.studioName)
                    LabeledContent("Status", value: client.connected ? "Connected" : "Offline")
                    if let url = client.credentials?.baseURL {
                        LabeledContent("Address", value: url.replacingOccurrences(of: "http://", with: ""))
                    }
                }

                Section("Reminders") {
                    Button("Enable post & shoot notifications") {
                        Task {
                            _ = await ReminderScheduler.requestPermissionAndSync(db: client.db, today: client.today)
                        }
                    }
                }

                Section {
                    Button("Unpair this iPhone", role: .destructive) {
                        client.unpairLocally()
                        dismiss()
                    }
                }
            }
            .navigationTitle("Connection")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }
}
