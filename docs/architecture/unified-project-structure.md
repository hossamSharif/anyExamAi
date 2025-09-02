# Unified Project Structure

```
anyExamAi/
├── .github/                    # CI/CD workflows
│   └── workflows/
│       ├── ci.yaml
│       └── deploy.yaml
├── apps/                       # Application packages
│   ├── web/                    # Frontend application
│   │   ├── src/
│   │   │   ├── app/            # Next.js 15 App Router
│   │   │   ├── components/     # UI components
│   │   │   ├── lib/            # Frontend utilities
│   │   │   └── stores/         # Zustand state management
│   │   ├── public/             # Static assets
│   │   ├── tests/              # Frontend tests
│   │   └── package.json
│   └── api/                    # Backend application
│       ├── src/
│       │   ├── server/         # tRPC routers and services
│       │   ├── workers/        # Background processing
│       │   └── lib/            # Backend utilities
│       ├── tests/              # Backend tests
│       └── package.json
├── packages/                   # Shared packages
│   ├── shared/                 # Shared types/utilities
│   │   ├── src/
│   │   │   ├── types/          # TypeScript interfaces
│   │   │   ├── constants/      # Shared constants
│   │   │   └── utils/          # Shared utilities
│   │   └── package.json
│   ├── ui/                     # Shared UI components
│   │   ├── src/
│   │   └── package.json
│   └── config/                 # Shared configuration
│       ├── eslint/
│       ├── typescript/
│       └── jest/
├── infrastructure/             # Supabase configuration
│   └── supabase/
│       ├── migrations/
│       └── config.toml
├── scripts/                    # Build/deploy scripts
├── docs/                       # Documentation
│   ├── prd.md
│   ├── architecture.md
│   └── api-docs.md
├── .env.example                # Environment template
├── package.json                # Root package.json
├── package-lock.json           # npm workspace lockfile
└── README.md
```
