import Foundation

/// What Pockets leaves for the widgets every time your money changes (app/src/lib/widgets.ts builds it).
/// Amounts come already written the way the app writes them (currency, cents, hidden or not), and every bar or line
/// comes as a share from 0 to 1: a widget never does money maths, so it can never disagree with the app.
struct Snap: Codable, Sendable {
    /// The day it is true for, "2026-11-12". The app leaves the next days too, so midnight needs no app.
    var date: String
    var lang: String
    /// Amounts are written as dots (the eye in the app, or the lock).
    var hidden: Bool
    var safe: Safe
    var pockets: [Pocket]
    var bills: Bills
    var quick: Quick
    var pay: Pay
    var cards: [Card]
    var goals: [Goal]
    var people: People
    var worth: Worth
    var spend: Spend
    var streak: Streak

    struct Safe: Codable, Sendable {
        var title: String
        var day: Face, week: Face, month: Face
        var bars: [Bar]
        /// Where the daily share sits on the bars, 0 to 1.
        var line: Double
        /// How the week is going, in one sentence.
        var verdict: String
    }
    struct Face: Codable, Sendable { var left: String; var of: String; var ratio: Double; var tone: Tone; var note: String }
    enum Tone: String, Codable, Sendable { case fine, careful, over }
    struct Bar: Codable, Sendable { var day: String; var h: Double; var when: When; var over: Bool; var amt: String }
    enum When: String, Codable, Sendable { case past, today, next }

    struct Pocket: Codable, Sendable, Identifiable { var id: String; var name: String; var icon: String; var hue: Double; var left: String; var of: String; var ratio: Double; var tone: Tone; /** "today $24.100" */ var today: String; var ends: String }

    struct Bills: Codable, Sendable { var left: String; var paid: Double; var paidCount: Int; var count: Int; var rows: [Bill]; var month: Month }
    struct Bill: Codable, Sendable, Identifiable { var id: String; var name: String; var amt: String; var hue: Double; var icon: String; var day: String; var weekday: String; var month: String; var when: String; var soon: Bool; var late: Bool; var auto: Bool; var canPay: Bool }
    /// A month as a grid: which weekday it starts on (0 = Monday), and the days with something on them.
    struct Month: Codable, Sendable { var name: String; var first: Int; var days: Int; var today: Int; var marks: [Mark] }
    struct Mark: Codable, Sendable { var day: Int; var hue: Double; var paid: Bool; var pay: Bool }

    struct Quick: Codable, Sendable { var often: [Often]; var last: [Row]; var symbol: String; var group: String; var dec: String; var cents: Bool }
    struct Often: Codable, Sendable, Identifiable { var id: String; var name: String; var amt: String; var hue: Double; var icon: String }
    struct Row: Codable, Sendable, Identifiable { var id: String; var name: String; var sub: String; var amt: String; var hue: Double; var icon: String }

    struct Pay: Codable, Sendable { var days: Int; var total: Int; var on: String; var name: String; var amt: String; var perDay: String; var left: String; var real: [Double]; var even: [Double]; var tone: Tone; var note: String; var before: String; /** The first day, written under the chart. */ var from: String; /** Bills on the way there. */ var marks: [At]; var rows: [Bill] }

    struct At: Codable, Sendable { var at: Double; var hue: Double }

    struct Card: Codable, Sendable, Identifiable { var id: String; var name: String; var hue: Double; var pay: String; var due: String; var dueIn: String; var soon: Bool; var late: Bool; var clear: Bool; var owes: String; var later: String; var used: Double; var free: String; /** The stretch it is in, written at both ends, and how far along today is. */ var from: String; var to: String; var at: Double }

    struct Goal: Codable, Sendable, Identifiable { var id: String; var name: String; var icon: String; var hue: Double; var saved: String; var target: String; var left: String; var ratio: Double; var month: String; var when: String; var step: String }

    struct People: Codable, Sendable { var owed: String; var owe: String; var net: String; var share: Double; var rows: [Person] }
    struct Person: Codable, Sendable, Identifiable { var id: String; var name: String; var hue: Double; var amt: String; var mine: Bool; var size: Double; var note: String }

    struct Worth: Codable, Sendable { var total: String; var change: String; var up: Bool; var line: [Double]; var labels: [String]; var have: String; var owe: String; var share: Double; var rows: [Row]; var parts: [Part] }
    struct Part: Codable, Sendable { var name: String; var share: Double; var hue: Double }

    struct Spend: Codable, Sendable { var month: String; var total: String; var cats: [Cat]; var than: String; var less: Bool; var heat: [Double]; var first: Int; var today: Int }
    struct Cat: Codable, Sendable, Identifiable { var id: String; var name: String; var icon: String; var hue: Double; var amt: String; var share: Double; var pct: String; var change: String; var less: Bool }

    /// The days in a row with something noted. The app gives the last marked day and how many end on it, and the days marked
    /// on a widget since then are added here, because the app hasn't seen them yet.
    struct Streak: Codable, Sendable {
        var last: String; var run: Int; var best: Int; var zero: Bool; var week: [Day]; var marked: [String]; var month: Page; var goals: [Int]
        struct Day: Codable, Sendable { var date: String; var day: String }
        struct Page: Codable, Sendable { var name: String; var key: String; var first: Int; var days: Int; var today: Int }
        func isMarked(_ date: String, _ touched: Set<String>) -> Bool { marked.contains(date) || touched.contains(date) }
        /// Up to today, or to yesterday while today isn't marked: it doesn't break until the day ends.
        func now(_ today: String, _ touched: Set<String>) -> Int {
            var n = 0
            for d in week.reversed() {
                if d.date == last { return n + run }
                if touched.contains(d.date) { n += 1 } else if d.date != today { return n }
            }
            return n
        }
    }

    /// The widgets speak the app's language, not the phone's.
    func t(_ en: String, _ es: String) -> String { lang == "es" ? es : en }
}
