import SwiftUI

struct PairingView: View {
    @Environment(CdeClient.self) private var client
    @State private var showingScanner = false
    @State private var manualURL = ""
    @State private var pairing = false
    @State private var errorText: String?

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 24) {
                Spacer(minLength: 12)

                VStack(alignment: .leading, spacing: 8) {
                    Text("CDE")
                        .font(.largeTitle.weight(.semibold))
                    Text("Pair with your Mac to capture ideas, follow your shot list while filming, and copy captions ready to post.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }

                Button {
                    showingScanner = true
                } label: {
                    Label("Scan QR code on your Mac", systemImage: "qrcode.viewfinder")
                        .font(.headline)
                        .foregroundStyle(Color(.systemBackground))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                }
                .buttonStyle(.borderedProminent)
                .tint(.primary)
                .disabled(pairing)

                VStack(alignment: .leading, spacing: 8) {
                    Text("Or paste the pairing link")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    HStack(spacing: 8) {
                        TextField("http://192.168.1.x:port/pair?code=…", text: $manualURL)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .keyboardType(.URL)
                            .textFieldStyle(.roundedBorder)
                        Button("Pair") {
                            Task { await submit(manualURL) }
                        }
                        .buttonStyle(.bordered)
                        .disabled(manualURL.trimmingCharacters(in: .whitespaces).isEmpty || pairing)
                    }
                }

                if let err = errorText ?? client.errorMessage {
                    Text(err)
                        .font(.footnote)
                        .foregroundStyle(.red)
                }

                Text("Open CDE on your Mac › Workspace › Setup › Phone › Pair phone.")
                    .font(.caption)
                    .foregroundStyle(.secondary)

                Spacer()
            }
            .padding(24)
            .sheet(isPresented: $showingScanner) {
                NavigationStack {
                    QrScannerView { code in
                        showingScanner = false
                        Task { await submit(code) }
                    }
                    .ignoresSafeArea()
                    .navigationTitle("Scan QR code")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Cancel") { showingScanner = false }
                        }
                    }
                }
            }
        }
    }

    private func submit(_ url: String) async {
        pairing = true
        errorText = nil
        defer { pairing = false }
        do {
            try await client.pair(withPairingURL: url)
        } catch {
            errorText = error.localizedDescription
        }
    }
}
