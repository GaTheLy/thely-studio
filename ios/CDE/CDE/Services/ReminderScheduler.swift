import Foundation
import UserNotifications

enum ReminderScheduler {
    static func requestPermissionAndSync(db: CdeDb, today: String) async -> Bool {
        let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        if granted {
            sync(db: db, today: today)
        }
        return granted
    }

    static func clearAll() {
        UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
    }

    /// Schedules local iOS notifications for upcoming posts with reminders set and shoot blocks.
    static func sync(db: CdeDb, today: String) {
        let center = UNUserNotificationCenter.current()
        center.getNotificationSettings { settings in
            guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else {
                return
            }
            center.removeAllPendingNotificationRequests()

            let fmt = DateFormatter()
            fmt.calendar = Calendar(identifier: .gregorian)
            fmt.locale = Locale(identifier: "en_US_POSIX")
            fmt.dateFormat = "yyyy-MM-dd'T'HH:mm"
            let now = Date()

            for output in db.outputs.values where output.status == "reminder-set" {
                guard let scheduledAt = output.scheduledAt,
                      let date = fmt.date(from: scheduledAt),
                      date > now
                else { continue }
                let pieceTitle = db.pieces[output.pieceId]?.title ?? output.label
                let content = UNMutableNotificationContent()
                content.title = "Ready to post: \(output.label)"
                content.body = "\(pieceTitle) — open CDE to copy your caption."
                content.sound = .default

                let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: date)
                let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
                let req = UNNotificationRequest(identifier: "post-\(output.id)", content: content, trigger: trigger)
                center.add(req)
            }

            for block in db.blocks.values where block.kind == "shoot" && block.date >= today {
                let timeStr = block.time ?? "09:00"
                guard let date = fmt.date(from: "\(block.date)T\(timeStr)"), date > now else { continue }
                let pieceTitle = db.pieces[block.pieceId]?.title ?? "Shoot"
                let content = UNMutableNotificationContent()
                content.title = "Shoot starting: \(pieceTitle)"
                content.body = "Your shot list is ready in CDE."
                content.sound = .default

                let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: date)
                let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
                let req = UNNotificationRequest(identifier: "shoot-\(block.id)", content: content, trigger: trigger)
                center.add(req)
            }
        }
    }
}
