import Foundation

struct MemberAccount: Decodable {
    let email: String
    let pro: Bool
    let hasSubscription: Bool
    let remaining: Int
    let history: [SavedCreation]
}
struct SavedCreation: Decodable {
    let tool: String
    let result: String
    let created_at: String
}
struct GenerationResponse: Decodable {
    let result: String
    let remaining: Int
}
private struct EmptyResponse: Decodable { let ok: Bool }
private struct ErrorResponse: Decodable { let error: String }

struct BeautyBossAPIError: LocalizedError {
    let status: Int
    let message: String
    var errorDescription: String? { message }
}

// Never follow redirects: the OTP, cookie and prompts must stay on the configured origin.
private final class RejectRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

final class BeautyBossAPI {
    let origin: URL
    private let session: URLSession

    // No default network destination. The build must deliberately opt in to an isolated test API.
    static func configured() -> BeautyBossAPI? {
        guard let raw = Bundle.main.object(forInfoDictionaryKey: "BeautyBossStagingOrigin") as? String,
              let parts = URLComponents(string: raw),
              parts.scheme == "https", let host = parts.host, !host.isEmpty,
              parts.user == nil, parts.password == nil,
              parts.query == nil, parts.fragment == nil,
              parts.path.isEmpty || parts.path == "/",
              parts.port == nil,
              let url = parts.url else { return nil }
        // Refuse the known production domains, including the public redirect.
        guard !["beautyboss-ai-nine.vercel.app", "trybeautyboss.vercel.app"].contains(host.lowercased()) else { return nil }
        return BeautyBossAPI(origin: url)
    }

    private init(origin: URL) {
        self.origin = origin
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.httpShouldSetCookies = true
        config.httpCookieAcceptPolicy = .onlyFromMainDocumentDomain
        config.timeoutIntervalForRequest = 45
        let delegate = RejectRedirects()
        session = URLSession(configuration: config, delegate: delegate, delegateQueue: nil)
    }

    private func request<T: Decodable>(_ endpoint: String, body: [String: String]? = nil) async throws -> T {
        let url = origin.appendingPathComponent("api").appendingPathComponent(endpoint)
        var request = URLRequest(url: url)
        request.mainDocumentURL = origin
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            // Match the existing HTTPS same-origin API contract; cookie auth remains server-enforced.
            request.setValue("https://" + (origin.host ?? ""), forHTTPHeaderField: "Origin")
            request.httpBody = try JSONEncoder().encode(body)
        }
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else {
            throw BeautyBossAPIError(status: 0, message: "Could not reach BeautyBoss.")
        }
        guard (200..<300).contains(http.statusCode) else {
            let message = (try? JSONDecoder().decode(ErrorResponse.self, from: data))?.error ?? "Request failed. Please try again."
            throw BeautyBossAPIError(status: http.statusCode, message: message)
        }
        return try JSONDecoder().decode(T.self, from: data)
    }

    func sendCode(email: String) async throws {
        let _: EmptyResponse = try await request("account", body: ["action": "request", "email": email])
    }
    func verify(email: String, code: String) async throws -> MemberAccount {
        let _: EmptyResponse = try await request("account", body: ["action": "verify", "email": email, "code": code])
        return try await account()
    }
    func account() async throws -> MemberAccount { try await request("account") }
    func generate(tool: BeautyTool, prompt: String) async throws -> GenerationResponse {
        try await request("generate", body: ["tool": tool.rawValue, "text": prompt])
    }
    func logout() async throws {
        defer { clearCookies() }
        let _: EmptyResponse = try await request("account", body: ["action": "logout"])
    }
    func clearCookies() {
        if let storage = session.configuration.httpCookieStorage {
            for cookie in storage.cookies ?? [] { storage.deleteCookie(cookie) }
        }
    }
    deinit { session.invalidateAndCancel() }
}
