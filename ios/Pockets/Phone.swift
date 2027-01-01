#if os(iOS)
import AuthenticationServices
import CryptoKit
import LocalAuthentication
import SwiftUI
import UserNotifications
import WebKit

/// What only the iPhone can do for the page: Face ID, reminders and the Google window.
/// The page asks with `phone(...)` (app/src/lib/native.ts) and gets an answer back.
@Observable
final class Phone: NSObject, WKScriptMessageHandlerWithReply, UNUserNotificationCenterDelegate, ASWebAuthenticationPresentationContextProviding {
    /// Face ID's own prompt is up: the page behind it doesn't need hiding.
    private(set) var asking = false
    @ObservationIgnored weak var page: Page?
    @ObservationIgnored private var window: ASWebAuthenticationSession?
    private let center = UNUserNotificationCenter.current()
    @ObservationIgnored private let ears = Ears()

    override init() { super.init(); center.delegate = self }

    /// What the page knows from the start (`window.pocketsPhone`). The Firebase file is only there once the app is registered (docs/pc-todo.md).
    static var facts: String {
        let lock = LAContext()
        _ = lock.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
        var facts: [String: Any] = ["bio": lock.biometryType == .touchID ? "Touch ID" : "Face ID", "google": google != nil, "ai": Brain.state]
        if let key = firebase?["API_KEY"], let app = firebase?["GOOGLE_APP_ID"] { facts["firebase"] = ["apiKey": key, "appId": app] }
        return String(data: try! JSONSerialization.data(withJSONObject: facts), encoding: .utf8)!
    }
    private static let firebase = Bundle.main.url(forResource: "GoogleService-Info", withExtension: "plist").flatMap { NSDictionary(contentsOf: $0) as? [String: Any] }?.compactMapValues { $0 as? String }
    private static var google: (id: String, scheme: String)? {
        guard let id = firebase?["CLIENT_ID"], let scheme = firebase?["REVERSED_CLIENT_ID"] else { return nil }
        return (id, scheme)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any], let ask = body["ask"] as? String else { return (nil, "bad request") }
        switch ask {
        case "canLock": return (LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil), nil)
        case "unlock": return (await unlock(body["why"] as? String ?? "POCKETS"), nil)
        case "allow": return ((try? await center.requestAuthorization(options: [.alert, .sound])) ?? false, nil)
        case "remind": return (await remind(body["items"] as? [[String: Any]] ?? []), nil)
        case "waiting":
            let next = await center.pendingNotificationRequests().compactMap { ($0.trigger as? UNTimeIntervalNotificationTrigger)?.nextTriggerDate()?.timeIntervalSince1970 }
            return (["items": next.count, "next": (next.min() ?? 0) * 1000], nil)
        case "test":
            let note = UNMutableNotificationContent()
            note.title = "POCKETS"; note.body = body["text"] as? String ?? ""; note.sound = .default; note.userInfo = ["url": "#calendar"]
            return ((try? await center.add(.init(identifier: "test", content: note, trigger: UNTimeIntervalNotificationTrigger(timeInterval: 5, repeats: false)))) != nil, nil)
        case "google":
            do { return (try await googleToken(), nil) } catch { return (nil, error is ASWebAuthenticationSessionError ? "popup" : "network") }
        case "inbox": return (Answered.waiting(), nil)
        case "inboxDone": Answered.done(body["ids"] as? [String] ?? []); return (true, nil)
        case "shortcut": return (addShortcut(body["name"] as? String ?? "POCKETS", file: body["file"] as? String ?? ""), nil)
        // Straight to a place of Apple's Shortcuts: a new shortcut, its list of automations, or a shortcut that runs.
        case "shortcuts": return (await UIApplication.shared.open(URL(string: "shortcuts://" + (body["at"] as? String ?? "")) ?? URL(string: "shortcuts://")!), nil)
        // The assistant (app/src/lib/brain.ts): Apple's AI fills in a shape or writes freely, and the microphone takes dictation.
        case "aiState": return (Brain.state, nil)
        case "aiWarm": Brain.warm(); Task { await Hearing.fetch() }; return (true, nil)
        case "ai":
            let text = body["text"] as? String ?? "", rules = body["rules"] as? String ?? ""
            do {
                if let shape = body["shape"] as? [String: Any] { return (try await Brain.fill(text, rules: rules, shape: shape), nil) }
                return (try await Brain.write(text, rules: rules) { [weak self] in self?.tell("pocketsWrote", ["id": body["id"] as? String ?? "", "text": $0]) }, nil)
            } catch { return (nil, "ai") }
        case "listen": return (await ears.start(body["lang"] as? String ?? "es") { [weak self] in self?.tell("pocketsHeard", ["text": $0, "loud": $1, "over": $2]) }, nil)
        case "listenEnd": if body["drop"] as? Bool == true { ears.stop() } else { ears.finish() }; return (true, nil)
        case "pdf": return (await Papers.read(body["data"] as? String ?? "", password: body["password"] as? String ?? ""), nil)
        default: return (nil, "unknown")
        }
    }

    /// Hands the page something while it's still going on: an event with its details.
    private func tell(_ event: String, _ detail: [String: Any]) {
        page?.web.callAsyncJavaScript("dispatchEvent(new CustomEvent(name, { detail }))", arguments: ["name": event, "detail": detail], in: nil, in: .page)
    }

    // MARK: Face ID

    /// Face ID, or the phone's passcode when it doesn't recognise you.
    private func unlock(_ why: String) async -> Bool {
        asking = true
        defer { asking = false }
        return (try? await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: why)) ?? false
    }

    // MARK: The shortcut

    /// Hands the shortcut to Apple's Shortcuts app, which asks before adding it. Its name there is the file's.
    /// ApplePay is Wallet's automation with "Agregar compra". Signed with `shortcuts sign --mode anyone`.
    private func addShortcut(_ name: String, file own: String) -> Bool {
        let file = FileManager.default.temporaryDirectory.appending(path: name.replacing("/", with: "-") + ".shortcut")
        guard let own = Bundle.main.url(forResource: own, withExtension: "shortcut"), let web = page?.web, let root = web.window?.rootViewController else { return false }
        try? FileManager.default.removeItem(at: file)
        guard (try? FileManager.default.copyItem(at: own, to: file)) != nil else { return false }
        let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        share.popoverPresentationController?.sourceView = web
        root.present(share, animated: true)
        return true
    }

    // MARK: Reminders

    /// Replaces every reminder waiting on this phone. -1: notifications were turned off in Settings. iOS keeps 64 at most; the page sends 60.
    private func remind(_ items: [[String: Any]]) async -> Int {
        center.removeAllPendingNotificationRequests()
        if items.isEmpty { return 0 }
        guard await center.notificationSettings().authorizationStatus == .authorized else { return -1 }
        var saved = 0
        for item in items {
            guard let at = item["at"] as? Double, let title = item["title"] as? String, let tag = item["tag"] as? String else { continue }
            let wait = at / 1000 - Date.now.timeIntervalSince1970
            guard wait > 0 else { continue }
            let note = UNMutableNotificationContent()
            note.title = title; note.body = item["body"] as? String ?? ""; note.sound = .default
            note.userInfo = ["url": item["url"] as? String ?? ""]
            if (try? await center.add(.init(identifier: tag, content: note, trigger: UNTimeIntervalNotificationTrigger(timeInterval: wait, repeats: false)))) != nil { saved += 1 }
        }
        return saved
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions { [.banner, .sound] }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        Door.link = response.notification.request.content.userInfo["url"] as? String
    }
    /// Opens the screen the tapped notification or widget talks about, the same way as on the web.
    func openLink() {
        guard let to = Door.link, to.hasPrefix("#") else { return }
        Door.link = nil
        page?.web.callAsyncJavaScript("location.hash = to", arguments: ["to": to], in: nil, in: .page)
    }

    // MARK: Google

    /// Google's sign-in in Apple's own secure window: Google refuses to open inside an app's page.
    private func googleToken() async throws -> String {
        guard let (id, scheme) = Self.google else { throw URLError(.userAuthenticationRequired) }
        let secret = Self.random(), state = Self.random(), back = scheme + ":/oauth2redirect"
        var ask = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        ask.queryItems = ["client_id": id, "redirect_uri": back, "response_type": "code", "scope": "openid email profile", "state": state, "prompt": "select_account",
                          "code_challenge": Self.web64(Data(SHA256.hash(data: Data(secret.utf8)))), "code_challenge_method": "S256"].map { URLQueryItem(name: $0, value: $1) }
        let answer: URL = try await withCheckedThrowingContinuation { done in
            let window = ASWebAuthenticationSession(url: ask.url!, callback: .customScheme(scheme)) { url, error in
                if let url { done.resume(returning: url) } else { done.resume(throwing: error ?? URLError(.unknown)) }
            }
            window.presentationContextProvider = self
            self.window = window
            window.start()
        }
        window = nil
        let got = URLComponents(url: answer, resolvingAgainstBaseURL: false)?.queryItems
        guard got?.first(where: { $0.name == "state" })?.value == state, let code = got?.first(where: { $0.name == "code" })?.value else { throw ASWebAuthenticationSessionError(.canceledLogin) }
        var trade = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        trade.httpMethod = "POST"
        trade.setValue("application/json", forHTTPHeaderField: "Content-Type")
        trade.httpBody = try JSONEncoder().encode(["client_id": id, "code": code, "code_verifier": secret, "grant_type": "authorization_code", "redirect_uri": back])
        struct Tokens: Decodable { let id_token: String }
        return try JSONDecoder().decode(Tokens.self, from: await URLSession.shared.data(for: trade).0).id_token
    }
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { page!.web.window! }
    private static func random() -> String { web64(Data((0..<32).map { _ in UInt8.random(in: .min ... .max) })) }
    private static func web64(_ data: Data) -> String { data.base64EncodedString().replacing("+", with: "-").replacing("/", with: "_").replacing("=", with: "") }
}
#endif
