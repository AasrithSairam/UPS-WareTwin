package com.waretwin.api;

import com.waretwin.model.AppUser;
import com.waretwin.model.AuthToken;
import com.waretwin.repo.AppUserRepo;
import com.waretwin.repo.AuthTokenRepo;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class AuthInterceptor implements HandlerInterceptor {
    private static final Set<String> PUBLIC = Set.of("/api/health", "/api/auth/status", "/api/auth/login", "/api/auth/first-manager");
    private static final Set<String> WORKER_READ = Set.of("/api/boxes", "/api/trucks", "/api/jobs", "/api/auth/me", "/api/crew/me", "/api/manual-tap");
    private static final Set<String> WORKER_WRITE = Set.of("/api/tap", "/api/auth/logout", "/api/breaks/end");

    private final AuthTokenRepo tokens;
    private final AppUserRepo users;

    public AuthInterceptor(AuthTokenRepo tokens, AppUserRepo users) {
        this.tokens = tokens;
        this.users = users;
    }

    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) throws Exception {
        String path = req.getRequestURI();
        String method = req.getMethod();
        if ("OPTIONS".equals(method) || !path.startsWith("/api/") || PUBLIC.contains(path)) return true;

        String header = req.getHeader("Authorization");
        AuthToken t = header != null && header.startsWith("Bearer ") ? tokens.findById(header.substring(7)).orElse(null) : null;
        if (t == null || Duration.between(t.createdAt, Instant.now()).toHours() >= 24) {
            return deny(res, 401, "Please log in.");
        }
        AppUser u = users.findById(t.userId).orElse(null);
        if (u == null) return deny(res, 401, "Please log in.");
        req.setAttribute("authUser", u);

        if ("MANAGER".equals(u.role)) return true;
        boolean allowed = ("GET".equals(method) && WORKER_READ.contains(path)) || ("POST".equals(method) && WORKER_WRITE.contains(path));
        return allowed || deny(res, 403, "Your account is not allowed to do this.");
    }

    private boolean deny(HttpServletResponse res, int status, String message) throws Exception {
        res.setStatus(status);
        res.setContentType("application/json");
        res.getWriter().write("{\"message\":\"" + message + "\"}");
        return false;
    }
}