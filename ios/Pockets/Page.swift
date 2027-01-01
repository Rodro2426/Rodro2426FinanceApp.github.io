import SwiftUI
import UniformTypeIdentifiers
import WebKit
#if os(iOS)
import WidgetKit
#endif

/// What the page says about its bar and what floats with it (app/src/lib/native.ts).
struct Bar: Decodable, Equatable {
    struct Item: Decodable, Equatable, Identifiable {
        let label, name, icon: String
        var id: String { label }
    }
    /// The number on top, once the band has scrolled away.
    struct Pill: Decodable, Equatable {
        let value, word, name: String
        let y: CGFloat
    }
    struct Notice: Decodable, Equatable {
        let title, body, bye, icon: String
        let act: String?
        let back, ink: [Double]
    }
    /// `away`: a sheet or a full page covers it. `k`: how much larger the iPhone's text size makes everything.
    let show, away, mini, dark: Bool
    /// The assistant's bubble is in the gap of the folded bar.
    let ask: Bool?
    let at: Int
    let k, x, y, w, h: CGFloat
    let add: String
    let tabs: [Item]
    let pill: Pill?
    let notice: Notice?
}

/// The start-up's buttons (app/src/ui/StartGlass.tsx): where they are and what they say.
struct Start: Decodable, Equatable {
    struct Item: Decodable, Equatable, Identifiable {
        let id, text, name: String
        let off: Bool
        let x, y, w, h: CGFloat
    }
    let start: [Item]
    /// `blue`: over the welcome's blue.
    let blue, dark: Bool
    let k: CGFloat
}

/// The same POCKETS as on the web, packed inside the app: it opens without a connection and keeps its data on the phone.
@Observable
final class Page: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    /// The only one: the shortcut uses it too, also with the app closed.
    static let shared = Page()
    private(set) var bar: Bar?
    private(set) var start: Start?
    /// Where the bar's mark is while a finger swipes the page from one tab to the next.
    private(set) var slide: CGFloat?
    /// The page is there: until then you see the opening screen.
    private(set) var ready = false
    /// The lock is on: your money is hidden while you switch apps.
    private(set) var locks = false
    #if os(iOS)
    let phone = Phone()
    #endif
    @ObservationIgnored private(set) var web: WKWebView!
    @ObservationIgnored private var saving: [ObjectIdentifier: URL] = [:]
    private static let home = URL(string: "pockets://app/index.html")!

    override init() {
        super.init()
        let setup = WKWebViewConfiguration()
        setup.setURLSchemeHandler(Files(), forURLScheme: "pockets")
        setup.userContentController.add(self, name: "pockets")
        #if os(iOS)
        phone.page = self
        Door.knock = { [weak self] in if self?.ready == true { self?.phone.openLink() } }
        setup.userContentController.addScriptMessageHandler(phone, contentWorld: .page, name: "phone")
        setup.userContentController.addUserScript(.init(source: "window.pocketsPhone=\(Phone.facts)", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        // The page behaves as when it's on the Home Screen: no website and no install guide.
        // The first time, it speaks the phone's language.
        let language = Locale.preferredLanguages.first?.hasPrefix("es") == true ? "es" : "en"
        setup.userContentController.addUserScript(.init(source: "Object.defineProperty(navigator,'standalone',{value:true});localStorage.getItem('pockets-lang')||localStorage.setItem('pockets-lang','\(language)')", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        setup.allowsInlineMediaPlaybackIfPossible()
        web = WKWebView(frame: .zero, configuration: setup)
        web.navigationDelegate = self
        web.uiDelegate = self
        #if DEBUG
        web.isInspectable = true
        #endif
        #if os(iOS)
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.isOpaque = false
        web.backgroundColor = .clear
        #endif
        web.load(URLRequest(url: Self.home))
    }

    /// A tap on Apple's glass is a click on the page's own.
    func click(_ selector: String) { web.evaluateJavaScript("document.querySelector('\(selector)')?.click()") }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any] else { return }
        if let kind = body["haptic"] as? String { return Self.vibrate(kind) }
        if let on = body["lock"] as? Bool { locks = on; return }
        #if os(iOS)
        if let feed = body["widgets"] as? String { if Feed.write(feed) { WidgetCenter.shared.reloadAllTimelines() }; return }
        #endif
        if let ask = body["shortcut"] as? String { return Ask.write(ask) }
        if let at = body["slide"] as? Double {
            let to = at < 0 ? nil : CGFloat(at), ms = body["ms"] as? Double ?? 0
            if ms > 0 { withAnimation(.timingCurve(0.22, 1, 0.36, 1, duration: ms / 1000)) { slide = to } } else { slide = to }
            return
        }
        guard let data = try? JSONSerialization.data(withJSONObject: body) else { return }
        if body["start"] != nil {
            guard let new = try? JSONDecoder().decode(Start.self, from: data) else { return }
            return withAnimation(.smooth(duration: 0.4)) { start = new }
        }
        guard let new = try? JSONDecoder().decode(Bar.self, from: data) else { return }
        withAnimation(.smooth(duration: 0.35)) {
            // The swipe left the mark on this tab: let go in the same step, or it jumps to the old tab for a moment.
            // Anywhere else, a new swipe is already moving it.
            if slide == CGFloat(new.at) { slide = nil }
            bar = new
        }
    }

    private static func vibrate(_ kind: String) {
        #if os(iOS)
        if kind == "success" { UINotificationFeedbackGenerator().notificationOccurred(.success) } else { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
        #endif
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { 
        withAnimation(.easeOut(duration: 0.2)) { ready = true }
        #if os(iOS)
        phone.openLink()
        #endif
    }

    /// Only POCKETS lives in here: any other address opens in Safari.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        if action.shouldPerformDownload { return .download }
        guard let url = action.request.url, action.targetFrame?.isMainFrame ?? true else { return .allow }
        if url.scheme == "pockets", url.path().hasPrefix("/site/") { Self.open(Self.website(url)); return .cancel }
        if url.scheme == "pockets" || url.scheme == "blob" || url.scheme == "about" { return .allow }
        if ["https", "mailto", "tel"].contains(url.scheme) { Self.open(url) }
        return .cancel
    }
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if url.scheme == "https" { Self.open(url) } else if url.scheme == "pockets", url.path().hasPrefix("/site/") { Self.open(Self.website(url)) }
        }
        return nil
    }
    /// iOS can close the page's process to free memory: open it again instead of showing a blank screen.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { bar = nil; start = nil; ready = false; webView.load(URLRequest(url: Self.home)) }

    /// Backups and Excel files: the page makes them and iOS asks where they go.
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        guard (try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)) != nil else { return nil }
        let file = folder.appending(path: suggestedFilename)
        saving[ObjectIdentifier(download)] = file
        return file
    }
    func downloadDidFinish(_ download: WKDownload) {
        guard let file = saving.removeValue(forKey: ObjectIdentifier(download)) else { return }
        #if os(iOS)
        let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        share.popoverPresentationController?.sourceView = web
        // The file has your money in it: once it's saved or sent, this copy goes.
        share.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
        web.window?.rootViewController?.present(share, animated: true)
        #else
        print("saved", file.path)
        #endif
    }
    func download(_ download: WKDownload, didFailWithError error: any Error, resumeData: Data?) {
        if let file = saving.removeValue(forKey: ObjectIdentifier(download)) { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
    }

    /// The website (the privacy policy) isn't packed in the app: it opens where it is published.
    private static func website(_ url: URL) -> URL { URL(string: "https://rodro2426.github.io/Rodro2426FinanceApp.github.io" + url.path())! }

    private static func open(_ url: URL) {
        #if os(iOS)
        UIApplication.shared.open(url)
        #else
        NSWorkspace.shared.open(url)
        #endif
    }
}

private extension WKWebViewConfiguration {
    func allowsInlineMediaPlaybackIfPossible() {
        #if os(iOS)
        allowsInlineMediaPlayback = true
        #endif
    }
}

/// Hands the page its files from inside the app.
final class Files: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        let root = Bundle.main.resourceURL!.appending(path: "web").standardizedFileURL
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        let file = root.appending(path: url.path() == "/" ? "index.html" : url.path(percentEncoded: false)).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else { return task.didFailWithError(URLError(.fileDoesNotExist)) }
        let kind = file.pathExtension == "js" ? "text/javascript" : UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": kind, "Content-Length": "\(data.count)"])!)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}
}

#if os(iOS)
struct PageView: UIViewRepresentable {
    let page: Page
    func makeUIView(context: Context) -> WKWebView { page.web }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
#else
// Only to try the app on a Mac without Xcode (ios/preview.sh).
struct PageView: NSViewRepresentable {
    let page: Page
    func makeNSView(context: Context) -> WKWebView { page.web }
    func updateNSView(_ view: WKWebView, context: Context) {}
}
#endif
