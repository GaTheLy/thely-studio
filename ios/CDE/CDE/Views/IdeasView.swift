import SwiftUI

struct IdeasView: View {
    @Environment(CdeClient.self) private var client
    @State private var segment = 0
    @State private var showNewIdea = false
    @State private var newTitle = ""
    @State private var newNotes = ""
    @State private var saving = false

    private var ideas: [Idea] {
        client.db.ideas.values.sorted { $0.createdAt > $1.createdAt }
    }

    private var finds: [Find] {
        client.db.finds.values.sorted { $0.savedAt > $1.savedAt }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker("View", selection: $segment) {
                    Text("Ideas (\(ideas.count))").tag(0)
                    Text("Finds (\(finds.count))").tag(1)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal)
                .padding(.bottom, 8)

                List {
                    if segment == 0 {
                        if ideas.isEmpty {
                            Text("No ideas yet. Tap + to capture one on the go.")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        } else {
                            ForEach(ideas) { idea in
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(idea.title)
                                        .font(.subheadline.weight(.medium))
                                    if !idea.notes.isEmpty {
                                        Text(idea.notes)
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                            .lineLimit(2)
                                    }
                                    HStack(spacing: 8) {
                                        if let fmt = idea.suggestedFormat {
                                            Text(fmt.replacingOccurrences(of: "-", with: " ").capitalized)
                                                .font(.caption2)
                                                .foregroundStyle(.secondary)
                                        }
                                        if idea.fromPhone == true {
                                            Text("From iPhone")
                                                .font(.caption2)
                                                .foregroundStyle(.secondary)
                                        }
                                    }
                                }
                                .padding(.vertical, 2)
                                .swipeActions(edge: .trailing) {
                                    Button(role: .destructive) {
                                        Task {
                                            try? await client.callVoid("removeIdea", args: [idea.id])
                                            await client.refresh()
                                        }
                                    } label: {
                                        Label("Delete", systemImage: "trash")
                                    }
                                }
                            }
                        }
                    } else {
                        if finds.isEmpty {
                            Text("No finds yet.")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        } else {
                            ForEach(finds) { find in
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(find.source)
                                        .font(.caption2.monospaced())
                                        .foregroundStyle(.secondary)
                                    if let rawUrl = find.url, let url = URL(string: rawUrl) {
                                        Link(find.title, destination: url)
                                            .font(.subheadline.weight(.medium))
                                    } else {
                                        Text(find.title)
                                            .font(.subheadline.weight(.medium))
                                    }
                                    if !find.why.isEmpty {
                                        Text(find.why)
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                            .lineLimit(2)
                                    }
                                }
                                .padding(.vertical, 2)
                                .swipeActions(edge: .trailing) {
                                    Button(role: .destructive) {
                                        Task {
                                            try? await client.callVoid("deleteFind", args: [find.id])
                                            await client.refresh()
                                        }
                                    } label: {
                                        Label("Dismiss", systemImage: "xmark")
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Ideas")
            .refreshable { await client.refresh() }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showNewIdea = true
                    } label: {
                        Image(systemName: "plus")
                    }
                }
            }
            .sheet(isPresented: $showNewIdea) {
                NavigationStack {
                    Form {
                        Section("Idea") {
                            TextField("What's the idea?", text: $newTitle)
                            TextField("Quick notes (optional)", text: $newNotes, axis: .vertical)
                                .lineLimit(3...6)
                        }
                    }
                    .navigationTitle("New idea")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Cancel") { showNewIdea = false }
                        }
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Save") {
                                Task { await saveIdea() }
                            }
                            .disabled(newTitle.trimmingCharacters(in: .whitespaces).isEmpty || saving)
                        }
                    }
                }
            }
        }
    }

    private func saveIdea() async {
        saving = true
        defer { saving = false }
        let payload: [String: Any] = [
            "title": newTitle.trimmingCharacters(in: .whitespacesAndNewlines),
            "notes": newNotes.trimmingCharacters(in: .whitespacesAndNewlines),
            "fromPhone": true,
        ]
        if (try? await client.callVoid("createIdea", args: [payload])) != nil {
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            newTitle = ""
            newNotes = ""
            showNewIdea = false
            await client.refresh()
        }
    }
}
