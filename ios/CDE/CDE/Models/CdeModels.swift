import Foundation

struct CdeDb: Codable {
    var pieces: [String: Piece] = [:]
    var outputs: [String: Output] = [:]
    var blocks: [String: WorkBlock] = [:]
    var scripts: [String: Script] = [:]
    var shots: [String: Shot] = [:]
    var topics: [String: Topic] = [:]
    var finds: [String: Find] = [:]
    var tasks: [String: CdeTask] = [:]
    var messages: [String: ChatMessage] = [:]
    var ideas: [String: Idea] = [:]
    var changes: [String: AgentChange] = [:]
    var settings: Settings = Settings()

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        pieces = try c.decodeIfPresent([String: Piece].self, forKey: .pieces) ?? [:]
        outputs = try c.decodeIfPresent([String: Output].self, forKey: .outputs) ?? [:]
        blocks = try c.decodeIfPresent([String: WorkBlock].self, forKey: .blocks) ?? [:]
        scripts = try c.decodeIfPresent([String: Script].self, forKey: .scripts) ?? [:]
        shots = try c.decodeIfPresent([String: Shot].self, forKey: .shots) ?? [:]
        topics = try c.decodeIfPresent([String: Topic].self, forKey: .topics) ?? [:]
        finds = try c.decodeIfPresent([String: Find].self, forKey: .finds) ?? [:]
        tasks = try c.decodeIfPresent([String: CdeTask].self, forKey: .tasks) ?? [:]
        messages = try c.decodeIfPresent([String: ChatMessage].self, forKey: .messages) ?? [:]
        ideas = try c.decodeIfPresent([String: Idea].self, forKey: .ideas) ?? [:]
        changes = try c.decodeIfPresent([String: AgentChange].self, forKey: .changes) ?? [:]
        settings = try c.decodeIfPresent(Settings.self, forKey: .settings) ?? Settings()
    }
}

struct Piece: Codable, Identifiable, Hashable {
    var id: String
    var title: String
    var format: String
    var stage: String
    var targetDate: String?
    var ideaId: String
    var shootKit: String?

    var stageLabel: String {
        switch stage {
        case "queued": return "Queued"
        case "writing": return "Writing"
        case "production": return "Production"
        case "editing": return "Editing"
        case "scheduled": return "Scheduled"
        case "published": return "Published"
        default: return stage.capitalized
        }
    }

    var formatLabel: String {
        switch format {
        case "long-video": return "Long video"
        case "short": return "Short"
        case "article": return "Article"
        case "carousel": return "Carousel"
        case "photo": return "Photo"
        default: return format
        }
    }
}

struct Output: Codable, Identifiable, Hashable {
    var id: String
    var pieceId: String
    var platform: String
    var kind: String
    var label: String
    var scheduledAt: String?
    var status: String
    var postedAt: String?
    var title: String?
    var caption: String?
    var description: String?
    var hashtags: [String]?

    var copyableText: String {
        var parts: [String] = []
        if let caption, !caption.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            parts.append(caption.trimmingCharacters(in: .whitespacesAndNewlines))
        } else if let description, !description.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            parts.append(description.trimmingCharacters(in: .whitespacesAndNewlines))
        } else if let title, !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            parts.append(title.trimmingCharacters(in: .whitespacesAndNewlines))
        }
        if let hashtags, !hashtags.isEmpty {
            let line = hashtags.map { $0.hasPrefix("#") ? $0 : "#\($0)" }.joined(separator: " ")
            parts.append(line)
        }
        return parts.joined(separator: "\n\n")
    }
}

struct WorkBlock: Codable, Identifiable, Hashable {
    var id: String
    var pieceId: String
    var kind: String
    var date: String
    var time: String?
    var hours: Double?
}

struct Script: Codable {
    var pieceId: String
    var version: Int
    var blocks: [ScriptBlock]
}

struct ScriptBlock: Codable, Identifiable {
    var id: String
    var section: String?
    var audio: String
    var visual: String?
}

struct Shot: Codable, Identifiable {
    var id: String
    var pieceId: String
    var order: Int
    var framing: String
    var line: String
    var description: String
    var location: String
    var done: Bool
}

struct Topic: Codable, Identifiable {
    var id: String
    var name: String
    var newToday: Int
}

struct Find: Codable, Identifiable {
    var id: String
    var kind: String
    var source: String
    var title: String
    var why: String
    var url: String?
    var savedAt: String
}

struct CdeTask: Codable, Identifiable {
    var id: String
    var pieceId: String
    var outputId: String?
    var title: String
    var due: String?
    var done: Bool
}

struct Idea: Codable, Identifiable {
    var id: String
    var title: String
    var notes: String
    var suggestedFormat: String?
    var fromPhone: Bool?
    var pillarId: String?
    var createdAt: String
}

struct IdeaPitch: Codable, Identifiable {
    var id: String
    var title: String
    var angle: String
    var suggestedFormat: String?
}

struct ChatMessage: Codable, Identifiable {
    var id: String
    var thread: String
    var role: String
    var text: String
    var changeIds: [String]
    var pitches: [IdeaPitch]?
    var failedPrompt: String?
    var at: String
}

struct AgentChange: Codable, Identifiable {
    var id: String
    var at: String
    var tool: String
    var summary: String
    var detail: String
    var undone: Bool
}

struct Settings: Codable {
    var studioName: String = "CDE"
    var phone: PhoneSettings = PhoneSettings()
    var agent: AgentSettings = AgentSettings()

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        studioName = try c.decodeIfPresent(String.self, forKey: .studioName) ?? "CDE"
        phone = try c.decodeIfPresent(PhoneSettings.self, forKey: .phone) ?? PhoneSettings()
        agent = try c.decodeIfPresent(AgentSettings.self, forKey: .agent) ?? AgentSettings()
    }
}

struct PhoneSettings: Codable {
    var paired: Bool = false
    var name: String?
    var lastSync: String?
}

struct AgentSettings: Codable {
    var provider: String?
}

struct AgentActivity: Codable {
    var phase: String
    var label: String
}

struct DbEventEnvelope: Codable {
    var type: String
    var thread: String?
    var state: String?
    var activity: AgentActivity?
}
