import SwiftUI

struct AgentView: View {
    @Environment(CdeClient.self) private var client
    @State private var thread = "ideas"
    @State private var draft = ""
    @State private var sending = false

    private var messages: [ChatMessage] {
        client.db.messages.values
            .filter { $0.thread == thread }
            .sorted { $0.at < $1.at }
    }

    private var isWorking: Bool {
        client.agentWorking[thread] == true
    }

    private var activityLabel: String {
        client.agentActivity[thread] ?? "Thinking…"
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker("Thread", selection: $thread) {
                    Text("Ideas").tag("ideas")
                    Text("Board").tag("board")
                }
                .pickerStyle(.segmented)
                .padding(.horizontal)
                .padding(.bottom, 8)

                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 14) {
                            if messages.isEmpty {
                                Text("Ask your Mac's AI agent to brainstorm ideas, research a topic, or plan your week.")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                                    .padding(.top, 32)
                            }
                            ForEach(messages) { msg in
                                messageRow(msg)
                                    .id(msg.id)
                            }
                            if isWorking {
                                HStack(spacing: 8) {
                                    ProgressView().controlSize(.small)
                                    Text(activityLabel)
                                        .font(.footnote)
                                        .foregroundStyle(.secondary)
                                    Spacer()
                                    Button("Stop") {
                                        Task { try? await client.callVoid("stopAgent", args: [thread]) }
                                    }
                                    .font(.caption)
                                }
                                .padding(12)
                                .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
                            }
                        }
                        .padding()
                    }
                    .onChange(of: messages.count) { _, _ in
                        if let lastId = messages.last?.id {
                            withAnimation { proxy.scrollTo(lastId, anchor: .bottom) }
                        }
                    }
                }

                Divider()
                HStack(spacing: 8) {
                    TextField("Message your agent…", text: $draft, axis: .vertical)
                        .lineLimit(1...4)
                        .textFieldStyle(.roundedBorder)
                    Button {
                        let text = draft.trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !text.isEmpty else { return }
                        Task { await send(text, clearDraft: true) }
                    } label: {
                        Image(systemName: "arrow.up.circle.fill")
                            .font(.title2)
                    }
                    .disabled(draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || isWorking || sending)
                }
                .padding(12)
            }
            .navigationTitle("Agent")
        }
    }

    @ViewBuilder
    private func messageRow(_ msg: ChatMessage) -> some View {
        let isUser = msg.role == "user"
        VStack(alignment: isUser ? .trailing : .leading, spacing: 8) {
            if !msg.text.isEmpty {
                Text(msg.text)
                    .font(.subheadline)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 9)
                    .background(isUser ? Color(.secondarySystemFill) : Color.clear, in: RoundedRectangle(cornerRadius: 14))
                    .frame(maxWidth: .infinity, alignment: isUser ? .trailing : .leading)
            }

            if let pitches = msg.pitches, !pitches.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    ForEach(pitches) { pitch in
                        let saved = client.db.ideas.values.contains { $0.title.lowercased() == pitch.title.lowercased() }
                        VStack(alignment: .leading, spacing: 4) {
                            Text(pitch.title)
                                .font(.subheadline.weight(.medium))
                            if !pitch.angle.isEmpty {
                                Text(pitch.angle)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            HStack(spacing: 8) {
                                if saved {
                                    Label("Saved", systemImage: "checkmark")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                } else {
                                    Button {
                                        Task {
                                            var payload: [String: Any] = ["title": pitch.title, "notes": pitch.angle, "fromPhone": true]
                                            if let f = pitch.suggestedFormat { payload["suggestedFormat"] = f }
                                            try? await client.callVoid("createIdea", args: [payload])
                                            UINotificationFeedbackGenerator().notificationOccurred(.success)
                                            await client.refresh()
                                        }
                                    } label: {
                                        Text("Save")
                                            .font(.caption.weight(.medium))
                                            .foregroundStyle(Color(.systemBackground))
                                    }
                                    .buttonStyle(.borderedProminent)
                                    .tint(.primary)
                                }
                                Button("Talk") {
                                    Task { await send("Tell me more about \"\(pitch.title)\" — what's the core angle?") }
                                }
                                .font(.caption)
                                .buttonStyle(.bordered)
                                .disabled(isWorking)
                            }
                            .padding(.top, 2)
                        }
                        if pitch.id != pitches.last?.id { Divider() }
                    }
                }
                .padding(12)
                .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
            }

            if let retry = msg.failedPrompt, msg.id == messages.last?.id {
                Button {
                    Task { await send(retry) }
                } label: {
                    Label("Retry", systemImage: "arrow.clockwise")
                        .font(.caption)
                }
                .buttonStyle(.bordered)
                .disabled(isWorking)
            }

            ForEach(msg.changeIds, id: \.self) { cid in
                if let change = client.db.changes[cid] {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(change.summary)
                                .font(.caption.weight(.medium))
                            Text("\(change.tool) · \(change.detail)")
                                .font(.caption2.monospaced())
                                .foregroundStyle(.secondary)
                        }
                        Spacer()
                        if change.undone {
                            Text("Undone")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                        } else {
                            Button("Undo") {
                                Task {
                                    try? await client.callVoid("undoChange", args: [change.id])
                                    await client.refresh()
                                }
                            }
                            .font(.caption)
                            .buttonStyle(.bordered)
                        }
                    }
                    .padding(10)
                    .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 10))
                }
            }
        }
    }

    private func send(_ text: String, clearDraft: Bool = false) async {
        sending = true
        defer { sending = false }
        do {
            try await client.callVoid("sendMessage", args: [thread, text])
            if clearDraft { draft = "" }
            await client.refresh()
        } catch {
            client.errorMessage = error.localizedDescription
        }
    }
}
