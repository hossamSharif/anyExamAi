# Introduction

This document outlines the complete fullstack architecture for **anyExamAi**, including backend systems, frontend implementation, and their integration. It serves as the single source of truth for AI-driven development, ensuring consistency across the entire technology stack.

This unified approach combines what would traditionally be separate backend and frontend architecture documents, streamlining the development process for modern fullstack applications where these concerns are increasingly intertwined.

## Starter Template or Existing Project

Based on the PRD technical assumptions, this project utilizes:

- **Next.js 15 App Router** as the primary fullstack framework
- **Supabase** as the Backend-as-a-Service platform
- **Vercel** deployment ecosystem

**Recommendation:** Use the **T3 Stack** or **Next.js + Supabase starter template** as they align perfectly with:
- Next.js 15 App Router
- Supabase integration patterns
- tRPC implementation
- TypeScript strictness
- Tailwind CSS configuration

This choice provides pre-configured authentication flows, database setup, and deployment pipelines while maintaining flexibility for the specialized vector embedding requirements.

## Change Log
| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2025-09-02 | v1.0 | Initial full-stack architecture creation | Winston (Architect) |
