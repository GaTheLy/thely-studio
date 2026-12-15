import SwiftUI

struct BoardView: View {
    @Environment(CdeClient.self) private var client

    private let stageOrder = ["queued", "writing", "production", "editing", "scheduled", "published"]

    private func pieces(in stage: String) -> [Piece] {
        client.db.pieces.values
            .filter { $0.stage == stage }
            .sorted { ($0.targetDate ?? "9999") < ($1.targetDate ?? "9999") }
    }

    var body: some View {
        NavigationStack {
            List {
                if client.db.pieces.isEmpty {
                    Text("No pieces on your board yet.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                } else {
                    ForEach(stageOrder, id: \.self) { stage in
                        let list = pieces(in: stage)
                        if !list.isEmpty {
                            Section(list[0].stageLabel) {
                                ForEach(list) { piece in
                                    NavigationLink(value: piece) {
                                        VStack(alignment: .leading, spacing: 3) {
                                            Text(piece.title)
                                                .font(.subheadline.weight(.medium))
                                            HStack(spacing: 6) {
                                                Text(piece.formatLabel)
                                                if let date = piece.targetDate {
                                                    Text("·")
                                                    Text(date)
                                                        .font(.caption.monospaced())
                                                }
                                            }
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                        }
                                        .padding(.vertical, 2)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Board")
            .navigationDestination(for: Piece.self) { piece in
                PieceDetailView(pieceId: piece.id)
            }
            .refreshable { await client.refresh() }
        }
    }
}
