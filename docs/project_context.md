# AI Agent Workflow Builder - Project Context

## Assignment

Build a workflow automation platform similar to a mini n8n.

Required stack:

* Nhost
* Hasura
* PostgreSQL
* GraphQL
* Next.js

## Core Features

### Organizations

Roles:

* owner
* editor
* viewer

Cross-organization isolation must be enforced.

### Workflow Step Types

* llm_call
* http_request
* db_write
* notify
* conditional_branch
* approval_gate

### Trigger Types

* manual
* webhook
* scheduled
* database event

### Workflow Execution

Workflow
→ Steps
→ Workflow Run
→ Step Runs

### Security

Layer 1:
Organization-based access control.

Layer 2:
Step-level permissions.

Only owners may:

* add db_write
* add notify
* create webhook triggers

Approval actions must verify role inside backend logic.

### Required Demo

1. Two organizations
2. Workflow containing:

   * llm_call
   * http_request
   * conditional_branch
   * approval_gate
3. Manual execution
4. Webhook execution
5. Live subscription updates
6. Org B cannot access Org A resources

## Current Progress

Phase 0

Completed:

* [ ] GitHub repository
* [ ] Nhost project
* [ ] Next.js setup
* [ ] Vercel setup

Next Phase:
Phase 1 - PostgreSQL schema design
# AI Agent Workflow Builder - Project Context

## Assignment

Build a workflow automation platform similar to a mini n8n.

Required stack:

* Nhost
* Hasura
* PostgreSQL
* GraphQL
* Next.js

## Core Features

### Organizations

Roles:

* owner
* editor
* viewer

Cross-organization isolation must be enforced.

### Workflow Step Types

* llm_call
* http_request
* db_write
* notify
* conditional_branch
* approval_gate

### Trigger Types

* manual
* webhook
* scheduled
* database event

### Workflow Execution

Workflow
→ Steps
→ Workflow Run
→ Step Runs

### Security

Layer 1:
Organization-based access control.

Layer 2:
Step-level permissions.

Only owners may:

* add db_write
* add notify
* create webhook triggers

Approval actions must verify role inside backend logic.

### Required Demo

1. Two organizations
2. Workflow containing:

   * llm_call
   * http_request
   * conditional_branch
   * approval_gate
3. Manual execution
4. Webhook execution
5. Live subscription updates
6. Org B cannot access Org A resources

## Current Progress

Phase 0

Completed:

* [ ] GitHub repository
* [ ] Nhost project
* [ ] Next.js setup
* [ ] Vercel setup

Next Phase:
Phase 1 - PostgreSQL schema design
