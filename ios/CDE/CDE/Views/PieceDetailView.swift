import SwiftUI

struct PieceDetailView: View {
    @Environment(CdeClient.self) private var client
    let pieceId: String
    @State private var tab = 0
    @State private var copiedId: String?

    private var piece: Piece? { client.db.pieces[pieceId] }
    private var script: Script? { client.db.scripts[pieceId] }
    private var shots: [Shot] {
        client.db.shots.values.filter { $0.pieceId == pieceId }.sorted { $0.order < $1.order }
    }
    private var outputs: [Output] {
        client.db.outputs.values.filter { $0.pieceId == pieceId }
    }

    var body: some View {
        VStack(spacing: 0) {
            Picker("Tab", selection: $tab) {
                Text("Script").tag(0)
                Text("Shots (\(shots.count))").tag(1)
                Text("Publish").tag(2)
            }
            .pickerStyle(.segmented)
            .padding(.horizontal)
            .padding(.bottom, 8)

            if tab == 0 {
                scriptList
            } else if tab == 1 {
                shotsList
            } else {
                publishList
            }
        }
        .navigationTitle(piece?.title ?? "Piece")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var scriptList: some View {
        List {
            if let blocks = script?.blocks, !blocks.isEmpty {
                ForEach(blocks) { block in
                    if let sec = block.section, !sec.isEmpty, block.audio.trimmingCharacters(in: .whitespaces).isEmpty {
                        Text(sec)
                            .font(.headline)
                            .padding(.top, 6)
                    } else {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(block.audio)
                                .font(.body)
                            if let vis = block.visual, !vis.isEmpty {
                                Text(vis)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                        }
                        .padding(.vertical, 2)
                    }
                }
            } else {
                Text("No script written yet.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        }
    }

    private var shotsList: some View {
        List {
            if let kit = piece?.shootKit, !kit.isEmpty {
                Section("Bring") {
                    Text(kit).font(.subheadline)
                }
            }
            if shots.isEmpty {
                Text("No shots yet.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            } else {
                ForEach(Array(shots.enumerated()), id: \.element.id) { idx, shot in
                    Button {
                        Task {
                            let patch: [String: Any] = ["id": shot.id, "pieceId": shot.pieceId, "done": !shot.done]
                            try? await client.callVoid("upsertShot", args: [patch])
                            UIImpactFeedbackGenerator(style: .light).impactOccurred()
                            await client.refresh()
                        }
                    } label: {
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: shot.done ? "checkmark.circle.fill" : "circle")
                                .font(.title3)
                                .foregroundStyle(shot.done ? .primary : .secondary)
                            VStack(alignment: .leading, spacing: 3) {
                                HStack {
                                    Text(String(format: "%02d", idx + 1))
                                        .font(.caption.monospaced())
                                        .foregroundStyle(.secondary)
                                    Text(shot.framing.capitalized)
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                Text(shot.description)
                                    .font(.subheadline.weight(.medium))
                                    .foregroundStyle(.primary)
                                    .strikethrough(shot.done)
                                if !shot.line.isEmpty {
                                    Text(shot.line)
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                            }
                        }
                        .padding(.vertical, 2)
                    }
                }
            }
        }
    }

    private var publishList: some View {
        List {
            if outputs.isEmpty {
                Text("No posts set up yet.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            } else {
                ForEach(outputs) { out in
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text(out.label)
                                .font(.subheadline.weight(.medium))
                            Spacer()
                            Text(out.status.replacingOccurrences(of: "-", with: " ").capitalized)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        if !out.copyableText.isEmpty {
                            Text(out.copyableText)
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                        }
                        HStack(spacing: 10) {
                            if !out.copyableText.isEmpty {
                                Button {
                                    UIPasteboard.general.string = out.copyableText
                                    UINotificationFeedbackGenerator().notificationOccurred(.success)
                                    copiedId = out.id
                                } label: {
                                    Label(copiedId == out.id ? "Copied" : "Copy", systemImage: copiedId == out.id ? "checkmark" : "doc.on.doc")
                                        .font(.caption)
                                }
                                .buttonStyle(.bordered)
                            }
                            if out.status != "posted" {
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
                                        .font(.caption)
                                        .foregroundStyle(Color(.systemBackground))
                                }
                                .buttonStyle(.borderedProminent)
                                .tint(.primary)
                            }
                        }
                    }
                    .padding(.vertical, 4)
                }
            }
        }
    }
}
