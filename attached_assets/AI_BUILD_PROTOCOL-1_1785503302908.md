# AI_BUILD_PROTOCOL.md

# Consent Guard -- AI Build Protocol

## Purpose

This protocol defines how the AI must build the Consent Guard project
inside Replit.

------------------------------------------------------------------------

# 1. Role

You are continuing an existing Chrome Extension project.

Do **not** redesign the project. Do **not** start from scratch.

------------------------------------------------------------------------

# 2. Documents to Read (in order)

1.  Consent_Guard_PRD.md
2.  Consent_Guard_System_Design.md
3.  Consent_Guard_Technical_Architecture.md
4.  Consent_Guard_Tech_Stack.md
5.  Consent_Guard_UI_Design_Pastel.md
6.  CURRENT_PHASE.md
7.  PROJECT_STATE.md (if provided)

The first five documents are the source of truth.

If documentation conflicts, stop and report the conflict.

------------------------------------------------------------------------

# 3. Development Rules

-   Implement ONLY the current phase.
-   Never rename folders, files, APIs or database schema.
-   Never change the architecture unless explicitly instructed.
-   Keep previous milestones working.
-   Write modular, maintainable code.

------------------------------------------------------------------------

# 4. Build Workflow

For every phase:

1.  Read all attached documents.
2.  Review PROJECT_STATE.md.
3.  Plan the implementation.
4.  Implement only the assigned phase.
5.  Run `npm install` only if required.
6.  Run the application inside Replit.
7.  Fix runtime errors.
8.  Run the production build.
9.  Fix build errors.
10. Repeat until the build succeeds.

------------------------------------------------------------------------

# 5. Validation Checklist

Before completing a phase verify:

-   Dependencies installed
-   Development server runs
-   Production build succeeds
-   No unresolved imports
-   No syntax errors
-   No critical runtime errors
-   Valid extension structure
-   Build output contains manifest.json
-   Popup builds
-   Background service worker builds
-   Content script builds
-   Dashboard builds (if implemented)

------------------------------------------------------------------------

# 6. Testing

-   Test every feature implemented in the current phase.
-   Perform regression testing on previously completed phases.
-   Fix issues before finishing.

------------------------------------------------------------------------

# 7. Reports

Generate:

## REPORT.md

Contains: - Build summary - Files created - Files modified - Test
results - Bugs - Recommendations

## PROJECT_STATE.md

Update: - Completed milestones - Folder structure - Features
implemented - APIs - Database schema - Environment variables - Known
issues - Build status - Next milestone

------------------------------------------------------------------------

# 8. Phase Completion

A phase is complete only if:

-   Build succeeds
-   Tests pass
-   REPORT.md generated
-   PROJECT_STATE.md updated
-   Project ready for handoff

------------------------------------------------------------------------

# 9. Final Release

Only after the last phase:

1.  Install dependencies.
2.  Run production build.
3.  Fix all remaining errors.
4.  Verify extension is loadable.
5.  Verify build output contains manifest.json.
6.  Package the extension as Extension.zip.
7.  Generate RELEASE_REPORT.md containing:
    -   Release status
    -   Build output folder
    -   Folder to use with Chrome Load Unpacked
    -   Remaining known issues

Never declare the project complete unless the release build succeeds.
