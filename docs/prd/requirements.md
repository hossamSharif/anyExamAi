# Requirements

## Functional Requirements

**FR1:** The system shall support document upload processing for PDF, DOCX, image files, and web links through Next.js API routes with PDF.js, mammoth.js, and Playwright integration

**FR2:** The system shall provide a categorized library of pre-curated educational content organized by subject (e.g., "Calculus I", "Organic Chemistry") with pre-computed embeddings stored in pgvector

**FR3:** The system shall prompt users for topic refinement when selecting general subjects (e.g., "chemistry" → specify organic, inorganic, physical chemistry)

**FR4:** The system shall generate variable-length exams between 5-50 questions using Claude API with semantic search of relevant content chunks

**FR5:** The system shall provide real-time progress indicators during document processing and exam generation using shadcn/ui components

**FR6:** The system shall deliver interactive web-based exam interfaces with immediate feedback, replacing static PDF downloads

**FR7:** The system shall implement user authentication and exam history tracking through Supabase Auth

**FR8:** The system shall support exam completion and scoring with results storage in PostgreSQL database

## Non-Functional Requirements

**NFR1:** The system shall process documents and generate exams within 30 seconds average processing time

**NFR2:** The system shall maintain 99.5% uptime with sub-2 second page load times across desktop and mobile browsers

**NFR3:** The system shall handle concurrent users during peak periods (finals week) without performance degradation

**NFR4:** The system shall maintain API costs below 40% of revenue through optimized Claude API and OpenAI embeddings usage

**NFR5:** The system shall ensure educational data privacy compliance with secure document handling and storage

**NFR6:** The system shall support responsive web design optimized for Chrome, Firefox, Safari, and Edge browsers
