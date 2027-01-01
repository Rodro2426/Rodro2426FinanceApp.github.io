#if os(iOS)
import PDFKit
import UIKit

/// Opens a PDF on the phone and gives the page its words (app/src/lib/scan.ts). Its password never leaves the phone.
enum Papers {
    /// `state`: "ok", "locked" (it needs a password), "wrong" (that wasn't it), "many" or "kind" (it isn't a PDF).
    /// Each page is its text, line by line, or a picture when it was scanned.
    static func read(_ data: String, password: String) async -> [String: Any] {
        guard let file = Data(base64Encoded: data), let pdf = PDFDocument(data: file) else { return ["state": "kind"] }
        if pdf.isLocked && !pdf.unlock(withPassword: password) { return ["state": password.isEmpty ? "locked" : "wrong"] }
        guard pdf.pageCount <= 20 else { return ["state": "many"] }
        return ["state": "ok", "pages": (0..<pdf.pageCount).compactMap { pdf.page(at: $0) }.map { page in
            let text = lines(page)
            return text.count > 40 ? ["text": text] : ["image": picture(page)]
        }]
    }

    /// A table's columns come as separate pieces: the ones at the same height are put back on one line, left to right.
    private static func lines(_ page: PDFPage) -> String {
        let pieces = (page.selection(for: page.bounds(for: .mediaBox))?.selectionsByLine() ?? []).map { ($0.bounds(for: page), $0.string ?? "") }.sorted { $0.0.midY > $1.0.midY }
        var rows: [[(CGRect, String)]] = []
        for piece in pieces {
            if let last = rows.last?.first, abs(last.0.midY - piece.0.midY) < 3 { rows[rows.count - 1].append(piece) } else { rows.append([piece]) }
        }
        return rows.map { $0.sorted { $0.0.minX < $1.0.minX }.map(\.1).joined(separator: "  ") }.joined(separator: "\n")
    }

    private static func picture(_ page: PDFPage) -> String {
        let box = page.bounds(for: .mediaBox), k = 2000 / max(box.width, box.height, 1)
        return page.thumbnail(of: CGSize(width: box.width * k, height: box.height * k), for: .mediaBox).jpegData(compressionQuality: 0.85)?.base64EncodedString() ?? ""
    }
}
#endif
