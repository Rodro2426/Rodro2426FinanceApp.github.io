import SwiftUI

/// 1. Puedes gastar. The band goes down as the money does: bright cobalt is what's left.
struct SafeView: View {
    @Environment(\.look) private var look
    var s: Snap, size: Size
    private var d: Snap.Face { s.safe.day }

    var body: some View {
        switch size {
        case .small: small
        case .medium: medium
        case .large: tall(full: false)
        case .full: tall(full: true)
        }
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(s.safe.title).jak(13, .bold, .white).lineLimit(1).minimumScaleFactor(0.8)
            Money(d.left, 33, .heavy, .white).padding(.top, 2)
            Spacer(minLength: 0)
            Text(d.note).jak(12, .semi, .white.opacity(0.92)).lineLimit(2).minimumScaleFactor(0.85)
        }
        .padding(16).padding(.trailing, 4).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background { Depth(share: d.ratio, tone: d.tone) }
    }

    private var medium: some View {
        HStack(alignment: .bottom, spacing: 18) {
            VStack(alignment: .leading, spacing: 0) {
                Text(s.safe.title).jak(13, .bold, .white).lineLimit(1).minimumScaleFactor(0.8)
                Spacer(minLength: 0)
                Money(d.left, 36, .heavy, .white)
                Text(d.note).jak(12, .semi, .white.opacity(0.92)).lineLimit(1).minimumScaleFactor(0.8).padding(.top, 1)
                Level(share: d.ratio, fill: look.meter(d.tone), track: .white.opacity(0.2), h: 7).padding(.top, 12)
            }.frame(maxWidth: .infinity, alignment: .leading)
            Week(bars: s.safe.bars, line: s.safe.line, onBand: true).frame(width: 148)
        }
        .padding(16).background { BandBack() }
    }

    private func tall(full: Bool) -> some View {
        VStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text(s.safe.title).jak(14, .bold, .white)
                    Spacer()
                    if full { Tap(.open("add")) { Icon("pk:plus", 18, look.mono ? .white : Look.hex(0x2f4fe0)).frame(width: 38, height: 38).background(look.mono ? .white.opacity(0.2) : .white, in: Circle()) } }
                }.frame(height: full ? 38 : 18)
                Money(d.left, 52, .heavy, .white).padding(.top, full ? 0 : 4)
                Text(d.note).jak(13, .semi, .white.opacity(0.92)).lineLimit(1).minimumScaleFactor(0.8)
                HStack(spacing: 10) {
                    tile(s.t("This week", "Esta semana"), s.safe.week)
                    tile(s.t("This month", "Este mes"), s.safe.month)
                }.padding(.top, 14)
            }
            .padding(16).padding(.bottom, 7)
            .background { BandBack() }
            .overlay(alignment: .bottom) { Strip(share: d.ratio, tone: d.tone) }
            VStack(spacing: 10) {
                Week(bars: s.safe.bars, line: s.safe.line, onBand: false).frame(maxHeight: full ? 118 : .infinity)
                if full {
                    Hair().padding(.vertical, 2)
                    VStack(spacing: 0) {
                        ForEach(Array(s.pockets.prefix(4))) { p in
                            Tap(.open("pocket/\(p.id)")) {
                                HStack(spacing: 11) {
                                    Tile(icon: p.icon, hue: p.hue, side: 34)
                                    VStack(alignment: .leading, spacing: 5) {
                                        HStack { Text(p.name).jak(13.5, .semi, look.ink).lineLimit(1); Spacer(minLength: 6); Money(p.left, 14.5, .heavy, p.tone == .over ? look.red : look.ink) }
                                        Level(share: p.ratio, fill: look.mono ? .white : look.onSoft(p.hue).opacity(0.85), track: look.soft(p.hue), h: 5)
                                    }
                                }
                            }.frame(maxHeight: .infinity)
                        }
                    }
                }
            }.padding(16)
        }.background(look.page)
    }

    private func tile(_ name: String, _ f: Snap.Face) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(name).jak(11.5, .semi, .white.opacity(0.92))
            Money(f.left, 18, .heavy, .white)
        }.frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 12).padding(.vertical, 9)
            .background(look.glass, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

/// The band behind the number, with the faint p.
struct BandBack: View {
    @Environment(\.look) private var look
    var body: some View {
        look.band.overlay(alignment: .topTrailing) { if !look.mono { GeometryReader { g in Ghost(height: g.size.height * 1.25).position(x: g.size.width * 0.72, y: g.size.height * 0.62) } } }.clipped()
    }
}

/// The meter on the band's bottom edge, straight from Home.
struct Strip: View {
    @Environment(\.look) private var look
    var share: Double, tone: Snap.Tone
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                look.mono ? Color.white.opacity(0.2) : Look.hex(0x2440c4)
                UnevenRoundedRectangle(bottomTrailingRadius: 4, topTrailingRadius: 4).fill(look.meter(tone)).frame(width: g.size.width * (tone == .over ? 1 : max(0.012, min(1, share))))
            }
        }.frame(height: 7)
    }
}

/// The small one: the bright part is what's left of today, with a mark like a measuring jug's.
struct Depth: View {
    @Environment(\.look) private var look
    var share: Double, tone: Snap.Tone
    var body: some View {
        GeometryReader { g in
            let y = g.size.height * max(0, min(1, share))
            ZStack(alignment: .top) {
                look.bandDeep
                (look.mono ? Color.white.opacity(0.16) : look.band).frame(height: y)
                if !look.mono { Ghost(height: g.size.height * 1.05).position(x: g.size.width * 0.74, y: g.size.height * 0.66) }
                Capsule().fill(look.meter(tone)).frame(width: 34, height: 6).position(x: g.size.width - 13, y: min(g.size.height - 14, max(14, y)))
            }
        }
    }
}

/// The week in seven bars: what went out each day against the day's share.
struct Week: View {
    @Environment(\.look) private var look
    var bars: [Snap.Bar], line: Double, onBand: Bool
    var body: some View {
        VStack(spacing: 6) {
            GeometryReader { g in
                ZStack(alignment: .bottom) {
                    HStack(alignment: .bottom, spacing: 7) {
                        ForEach(Array(bars.enumerated()), id: \.offset) { _, b in
                            RoundedRectangle(cornerRadius: 5, style: .continuous).fill(color(b))
                                .frame(height: b.when == .next ? max(6, g.size.height * line) : max(6, g.size.height * b.h))
                        }
                    }
                    if line > 0 {
                        Path { p in p.move(to: CGPoint(x: 0, y: g.size.height * (1 - line))); p.addLine(to: CGPoint(x: g.size.width, y: g.size.height * (1 - line))) }
                            .stroke(onBand ? .white.opacity(0.75) : look.ink3.opacity(0.8), style: StrokeStyle(lineWidth: 1.25, lineCap: .round, dash: [2.5, 4]))
                    }
                }
            }
            HStack(spacing: 7) {
                ForEach(Array(bars.enumerated()), id: \.offset) { _, b in
                    Text(b.day).jak(11, b.when == .today ? .heavy : .semi, b.when == .today ? (onBand ? .white : look.ink) : onBand ? .white.opacity(0.8) : look.ink3).frame(maxWidth: .infinity)
                }
            }
        }
    }
    private func color(_ b: Snap.Bar) -> Color {
        if b.when == .next { return onBand ? .white.opacity(0.13) : look.sunk }
        if b.over { return onBand ? look.meter(.over) : look.red }
        if onBand { return b.when == .today ? .white : .white.opacity(0.5) }
        return b.when == .today ? look.brand : look.brand.opacity(look.night ? 0.45 : 0.35)
    }
}
