import SwiftUI

struct TodayView: View {
    @Environment(CdeClient.self) private var client
    @Binding var showSettings: Bool
    @State private var copiedOutputId: String?

    private var dueOutputs: [Output] {
        client.db.outputs.values
            .filter { $0.status != "posted" && ($0.scheduledAt?.hasPrefix(client.today) == true || $0.status == "reminder-set") }
            .sorted { ($0.scheduledAt ?? "9999") < ($1.scheduledAt ?? "9999") }
    }

    private var todayBlocks: [WorkBlock] {
        client.db.blocks.values
            .filter { $0.date == client.today }
            .sorted { ($0.time ?? "99:99") < ($1.time ?? "99:99") }
    }

    private var openTasks: [CdeTask] {
        client.db.tasks.values
            .filter { !$0.done }
            .sorted { ($0.due ?? "9999") < ($1.due ?? "9999") }
    }

    var body: some View {
        NavigationStack {
            List {
                if !client.connected {
                    Section {
                        Label(client.errorMessage ?? "Reconnecting to your Mac…", systemImage: "wifi.slash")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }

                Section("Ready to post") {
                    if dueOutputs.isEmpty {
                        Text("Nothing scheduled to post right now.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(dueOutputs) { out in
                            let pieceTitle = client.db.pieces[out.pieceId]?.title ?? out.label
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text(pieceTitle)
                                        .font(.subheadline.weight(.medium))
                                    Spacer()
                                    if let time = out.scheduledAt?.split(separator: "T").last {
                                        Text(String(time))
                                            .font(.caption.monospaced())
                                            .foregroundStyle(.secondary)
                                    }
                                }
                                Text(out.label)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)

                                if !out.copyableText.isEmpty {
                                    Text(out.copyableText)
                                        .font(.footnote)
                                        .foregroundStyle(.secondary)
                                        .lineLimit(3)
                                }

                                HStack(spacing: 10) {
                                    if !out.copyableText.isEmpty {
                                        Button {
                                            UIPasteboard.general.string = out.copyableText
                                            UINotificationFeedbackGenerator().notificationOccurred(.success)
                                            copiedOutputId = out.id
                                        } label: {
                                            Label(copiedOutputId == out.id ? "Copied" : "Copy caption", systemImage: copiedOutputId == out.id ? "checkmark" : "doc.on.doc")
                                                .font(.caption.weight(.medium))
                                        }
                                        .buttonStyle(.bordered)
                                    }
                                    Button {
                                        Task {
                                            do {
                                                try await client.callVoid("markPosted", args: [out.id])
                                                UINotificationFeedbackGenerator().notificationOccurred(.success)
                                                await client.refresh()
                                            } catch {
                                                client.errorMessage = error.localizedDescription
                                            }
                                        }
                                    } label: {
                                        Label("I posted it", systemImage: "checkmark.circle")
                                            .font(.caption.weight(.medium))
                                            .foregroundStyle(Color(.systemBackground))
                                    }
                                    .buttonStyle(.borderedProminent)
                                    .tint(.primary)
                                }
                                .padding(.top, 2)
                            }
                            .padding(.vertical, 4)
                        }
                    }
                }

                if !todayBlocks.isEmpty {
                    Section("On today's schedule") {
                        ForEach(todayBlocks) { b in
                            let piece = client.db.pieces[b.pieceId]
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(piece?.title ?? "Work block")
                                        .font(.subheadline)
                                    Text(b.kind.capitalized)
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                if let t = b.time {
                                    Text(t)
                                        .font(.caption.monospaced())
                                        .foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                }

                if !openTasks.isEmpty {
                    Section("Tasks") {
                        ForEach(openTasks.prefix(12)) { task in
                            Button {
                                Task {
                                    try? await client.callVoid("toggleTask", args: [task.id])
                                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                                    await client.refresh()
                                }
                            } label: {
                                HStack(spacing: 10) {
                                    Image(systemName: task.done ? "checkmark.circle.fill" : "circle")
                                        .foregroundStyle(.secondary)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(task.title)
                                            .font(.subheadline)
                                            .foregroundStyle(.primary)
                                        if let title = client.db.pieces[task.pieceId]?.title {
                                            Text(title)
                                                .font(.caption)
                                                .foregroundStyle(.secondary)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle(client.db.settings.studioName.isEmpty ? "Today" : client.db.settings.studioName)
            .refreshable { await client.refresh() }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showSettings = true
                    } label: {
                        Image(systemName: client.connected ? "macbook.and.iphone" : "exclamationmark.icloud")
                    }
                }
            }
        }
    }
}
