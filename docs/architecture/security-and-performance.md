# Security and Performance

## Security Requirements

**Frontend Security:**
- CSP Headers: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'`
- XSS Prevention: Input sanitization and Content Security Policy enforcement
- Secure Storage: HTTPOnly cookies for sensitive data, sessionStorage for temporary exam state

**Backend Security:**
- Input Validation: Zod schema validation on all tRPC procedures
- Rate Limiting: 100 requests/minute per user, 1000 requests/minute per IP
- CORS Policy: Restricted to production domains only

**Authentication Security:**
- Token Storage: JWT tokens in HTTPOnly cookies with secure flags
- Session Management: 24-hour token expiry with automatic refresh
- Password Policy: Minimum 8 characters with complexity requirements

## Performance Optimization

**Frontend Performance:**
- Bundle Size Target: < 250KB initial bundle, < 1MB total
- Loading Strategy: Route-based code splitting with component lazy loading
- Caching Strategy: TanStack Query with 5-minute stale time, 30-minute cache time

**Backend Performance:**
- Response Time Target: < 200ms API responses, < 30s exam generation
- Database Optimization: pgvector HNSW indexes, connection pooling, query optimization
- Caching Strategy: Redis caching for frequently accessed content, 1-hour TTL
