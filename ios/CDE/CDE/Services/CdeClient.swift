import Foundation
import Observation

@MainActor
@Observable
final class CdeClient {
    var credentials: PairedCredentials?
    var db = CdeDb()
    var today: String = CdeClient.localToday()
    var connected = false
    var isLoading = false
    var errorMessage: String?
    var agentWorking: [String: Bool] = [:]
    var agentActivity: [String: String] = [:]

    private var sseTask: Task<Void, Never>?
    private var syncTask: Task<Void, Never>?

    init() {
        credentials = KeychainStore.load()
        if credentials != nil {
            startSync()
        }
    }

    var isPaired: Bool { credentials != nil }

    static func localToday() -> String {
        let fmt = DateFormatter()
        fmt.calendar = Calendar(identifier: .gregorian)
        fmt.locale = Locale(identifier: "en_US_POSIX")
        fmt.dateFormat = "yyyy-MM-dd"
        return fmt.string(from: Date())
    }

    func pair(withPairingURL rawURL: String) async throws {
        let trimmed = rawURL.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed),
              let scheme = url.scheme, (scheme == "http" || scheme == "https"),
              let host = url.host,
              let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              let code = components.queryItems?.first(where: { $0.name == "code" })?.value,
              !code.isEmpty
        else {
            throw CdeClientError.message("That doesn't look like a CDE pairing link.")
        }

        var pairComps = URLComponents()
        pairComps.scheme = scheme
        pairComps.host = host
        pairComps.port = url.port
        pairComps.path = "/pair"
        pairComps.queryItems = [URLQueryItem(name: "code", value: code)]
        guard let pairURL = pairComps.url else {
            throw CdeClientError.message("Invalid pairing URL.")
        }
        let portPart = url.port.map { ":\($0)" } ?? ""
        let baseURL = "\(scheme)://\(host)\(portPart)"

        var req = URLRequest(url: pairURL)
        req.httpMethod = "POST"
        req.timeoutInterval = 10
        let (data, response) = try await URLSession.shared.data(for: req)
        guard let http = response as? HTTPURLResponse else {
            throw CdeClientError.message("No response from your Mac.")
        }
        guard http.statusCode == 200 else {
            throw CdeClientError.message("Pairing code expired or invalid. Generate a new QR code on your Mac.")
        }

        struct PairResponse: Decodable {
            let ok: Bool
            let deviceName: String?
            let sessionToken: String?
        }
        let parsed = try JSONDecoder().decode(PairResponse.self, from: data)
        guard parsed.ok, let token = parsed.sessionToken, !token.isEmpty else {
            throw CdeClientError.message("Your Mac did not return a session token.")
        }

        let creds = PairedCredentials(baseURL: baseURL, token: token, deviceName: parsed.deviceName ?? "iPhone")
        KeychainStore.save(creds)
        credentials = creds
        errorMessage = nil
        await refresh()
        startEventStream()
    }

    func unpairLocally() {
        syncTask?.cancel()
        syncTask = nil
        sseTask?.cancel()
        sseTask = nil
        KeychainStore.delete()
        ReminderScheduler.clearAll()
        credentials = nil
        connected = false
        agentWorking = [:]
        agentActivity = [:]
        db = CdeDb()
    }

    func startSync() {
        syncTask?.cancel()
        syncTask = Task {
            await refresh()
            if !Task.isCancelled, credentials != nil {
                startEventStream()
            }
        }
    }

    func refresh() async {
        guard credentials != nil else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            async let todayVal = fetchToday()
            let snap: CdeDb = try await call("getSnapshot", args: [])
            guard credentials != nil else { return }
            db = snap
            if let t = await todayVal { today = t }
            connected = true
            errorMessage = nil
            ReminderScheduler.sync(db: snap, today: today)
        } catch let err as CdeClientError {
            guard credentials != nil else { return }
            if case .unpaired = err {
                unpairLocally()
                errorMessage = "This iPhone was unpaired on your Mac. Scan a new QR code to reconnect."
            } else {
                connected = false
                errorMessage = err.localizedDescription
            }
        } catch is DecodingError {
            guard credentials != nil else { return }
            connected = true
            errorMessage = "Received an unexpected update format from your Mac. Try updating CDE."
        } catch {
            guard credentials != nil else { return }
            connected = false
            errorMessage = "Couldn't reach your Mac. Make sure both devices are on the same Wi-Fi."
        }
    }

    private func fetchToday() async -> String? {
        guard let creds = credentials, let url = URL(string: "\(creds.baseURL)/api/today") else { return nil }
        var req = URLRequest(url: url)
        req.setValue("Bearer \(creds.token)", forHTTPHeaderField: "Authorization")
        req.timeoutInterval = 6
        guard let (data, resp) = try? await URLSession.shared.data(for: req),
              let http = resp as? HTTPURLResponse, http.statusCode == 200
        else { return nil }
        struct TodayResp: Decodable { let today: String? }
        return (try? JSONDecoder().decode(TodayResp.self, from: data))?.today
    }

    func call<T: Decodable>(_ method: String, args: [Any]) async throws -> T {
        let data = try await callRaw(method, args: args)
        let wrapped = try JSONDecoder().decode(RpcWrapper<T>.self, from: data)
        if !wrapped.ok {
            throw CdeClientError.message(wrapped.error ?? "Request failed.")
        }
        guard let value = wrapped.value else {
            throw CdeClientError.message("Unexpected empty response.")
        }
        return value
    }

    func callVoid(_ method: String, args: [Any]) async throws {
        let data = try await callRaw(method, args: args)
        struct VoidWrapper: Decodable {
            let ok: Bool
            let error: String?
        }
        let wrapped = try JSONDecoder().decode(VoidWrapper.self, from: data)
        if !wrapped.ok {
            throw CdeClientError.message(wrapped.error ?? "Request failed.")
        }
    }

    private func callRaw(_ method: String, args: [Any]) async throws -> Data {
        guard let creds = credentials, let url = URL(string: "\(creds.baseURL)/api/call") else {
            throw CdeClientError.unpaired
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 15
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(creds.token)", forHTTPHeaderField: "Authorization")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["method": method, "args": args])

        let (data, resp) = try await URLSession.shared.data(for: req)
        guard let http = resp as? HTTPURLResponse else {
            throw CdeClientError.message("No response from your Mac.")
        }
        if http.statusCode == 401 {
            throw CdeClientError.unpaired
        }
        return data
    }

    private func startEventStream() {
        sseTask?.cancel()
        guard let creds = credentials, let url = URL(string: "\(creds.baseURL)/api/events") else { return }

        sseTask = Task { [weak self] in
            while !Task.isCancelled {
                guard let self else { return }
                var req = URLRequest(url: url)
                req.setValue("Bearer \(creds.token)", forHTTPHeaderField: "Authorization")
                req.setValue("text/event-stream", forHTTPHeaderField: "Accept")
                req.timeoutInterval = 60 * 60

                do {
                    let wasDisconnected = !self.connected
                    let (bytes, resp) = try await URLSession.shared.bytes(for: req)
                    guard let http = resp as? HTTPURLResponse else {
                        self.connected = false
                        try? await Task.sleep(for: .seconds(3))
                        continue
                    }
                    if http.statusCode == 401 {
                        self.unpairLocally()
                        self.errorMessage = "This iPhone was unpaired on your Mac."
                        return
                    }
                    guard http.statusCode == 200 else {
                        self.connected = false
                        try? await Task.sleep(for: .seconds(3))
                        continue
                    }
                    self.connected = true
                    self.errorMessage = nil
                    if wasDisconnected {
                        await self.refresh()
                    }
                    for try await line in bytes.lines {
                        if Task.isCancelled { return }
                        guard line.hasPrefix("data:") else { continue }
                        let payload = String(line.dropFirst(5)).trimmingCharacters(in: .whitespaces)
                        guard let data = payload.data(using: .utf8),
                              let ev = try? JSONDecoder().decode(DbEventEnvelope.self, from: data)
                        else { continue }
                        await self.handleEvent(ev)
                    }
                    self.connected = false
                } catch {
                    self.connected = false
                }
                try? await Task.sleep(for: .seconds(3))
            }
        }
    }

    private func handleEvent(_ ev: DbEventEnvelope) async {
        switch ev.type {
        case "changed":
            await refresh()
        case "agent":
            if let thread = ev.thread {
                agentWorking[thread] = (ev.state == "working")
                if ev.state != "working" { agentActivity[thread] = nil }
            }
        case "activity":
            if let thread = ev.thread {
                agentActivity[thread] = ev.activity?.label
            }
        default:
            break
        }
    }
}

private struct RpcWrapper<U: Decodable>: Decodable {
    let ok: Bool
    let value: U?
    let error: String?
}

enum CdeClientError: LocalizedError {
    case unpaired
    case message(String)

    var errorDescription: String? {
        switch self {
        case .unpaired: return "Phone is not paired."
        case .message(let msg): return msg
        }
    }
}
