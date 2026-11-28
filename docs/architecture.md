# book-rag-pipeline Architecture

- Interactive diagram: https://gitdiagram.com/pradeep-psy/book-rag-pp
- Repository: https://github.com/pradeep-psy/book-rag-pp

## Overview

Book-RAG is a web application for uploading PDFs, processing them into searchable book content, and asking grounded questions with source inspection. The main path runs from upload through a queued ingestion worker (extraction, chunking, embeddings, indexing, and summaries) to chat retrieval and generated answers. The browser also supports book browsing, ingestion progress, reindexing, analytics, and paginated content inspection. Relationships shown are limited to excerpted calls, SOURCE INDEX references, or documented routes; unsampled internals are represented only where the tree and references support a subsystem.

Main entry points: [`server/src/workers/ingest-worker.js`](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/workers/ingest-worker.js) (Ingestion worker), [`server/src/services/chat.service.js`](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/chat.service.js) (Question answering), [`client/src/pages/ChatPage.jsx`](https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/pages/ChatPage.jsx) (Chat page), [`client/src/services/api.js`](https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/services/api.js) (API client)

## Diagram (Mermaid)

```mermaid
flowchart TD

subgraph group_browser["Browser application"]
  node_book_pages["Book pages<br/>[HomePage.jsx]"]
  node_upload_page["Upload page<br/>[UploadPage.jsx]"]
  node_uploader["PDF uploader<br/>[BookUploader.jsx]"]
  node_chat_page["Chat page<br/>[ChatPage.jsx]"]
  node_chat_ui["Chat interface<br/>[Chat.jsx]"]
  node_book_panel["Book inspection<br/>[SidePanel.jsx]"]
  node_api_client["API client<br/>[api.js]"]
end

subgraph group_http["API layer"]
  node_api_app["HTTP application<br/>[app.js]"]
  node_book_routes["Book routes<br/>[book.routes.js]"]
  node_chat_routes["Chat routes<br/>[chat.routes.js]"]
  node_upload_controller["Upload controller<br/>[pdf.controller.js]"]
  node_book_service["Book management<br/>[books.service.js]"]
end

subgraph group_ingest["PDF ingestion"]
  node_worker["Ingestion worker<br/>[ingest-worker.js]"]
  node_pdf_extract["PDF extraction<br/>[pdf-extractor.js]"]
  node_chunking["Text chunking<br/>[chunk.service.js]"]
  node_pdf_pages["Page records<br/>[pdf.service.js]"]
  node_summaries["Page summaries<br/>[summary.service.js]"]
end

subgraph group_answer["Chat and retrieval"]
  node_embedding_client["Embedding client"]
  node_vector_service["Vector retrieval<br/>[vector.service.js]"]
  node_chat_service["Question answering<br/>[chat.service.js]"]
  node_gemini_service["Text generation<br/>[gemini.service.js]"]
end

subgraph group_persistence["Storage and usage"]
  node_usage_service["Usage accounting<br/>[usage.service.js]"]
  node_pdf_storage["PDF file storage<br/>[file-storage.js]"]
  node_database[("PostgreSQL<br/>[db.js]")]
end

node_reader(("Reader"))
node_gemini_api{{"Gemini API"}}

node_reader -->|"browses"| node_book_pages
node_reader -->|"uploads"| node_upload_page
node_reader -->|"opens book"| node_chat_page
node_upload_page -->|"renders"| node_uploader
node_uploader -.->|"submits PDF"| node_api_client
node_book_pages -->|"loads books"| node_api_client
node_chat_page -->|"requests chat data"| node_api_client
node_chat_page -->|"renders"| node_chat_ui
node_chat_page -->|"renders"| node_book_panel
node_api_client -->|"calls API"| node_api_app
node_api_app -->|"mounts"| node_book_routes
node_api_app -->|"mounts"| node_chat_routes
node_book_routes -->|"routes upload"| node_upload_controller
node_book_routes -->|"calls"| node_book_service
node_upload_controller -->|"saves PDF"| node_pdf_storage
node_upload_controller -->|"queues ingestion"| node_pdf_pages
node_chat_routes -->|"dispatches"| node_chat_service
node_worker -->|"reads PDF"| node_pdf_storage
node_worker -->|"extracts"| node_pdf_extract
node_worker -->|"chunks text"| node_chunking
node_worker -->|"writes pages"| node_pdf_pages
node_worker -->|"embeds chunks"| node_embedding_client
node_worker -->|"inserts chunks"| node_vector_service
node_worker -->|"creates summaries"| node_summaries
node_worker -->|"records usage"| node_usage_service
node_worker -->|"updates jobs"| node_database
node_chat_service -->|"embeds query"| node_embedding_client
node_chat_service -->|"searches passages"| node_vector_service
node_chat_service -->|"generates answer"| node_gemini_service
node_chat_service -->|"records cost"| node_usage_service
node_chat_service -->|"reads and saves"| node_database
node_embedding_client -->|"requests embeddings"| node_gemini_api
node_gemini_service -.->|"generates text"| node_gemini_api

click node_book_pages "https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/pages/HomePage.jsx"
click node_upload_page "https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/pages/UploadPage.jsx"
click node_uploader "https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/components/BookUploader.jsx"
click node_chat_page "https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/pages/ChatPage.jsx"
click node_chat_ui "https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/components/Chat.jsx"
click node_book_panel "https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/components/SidePanel/SidePanel.jsx"
click node_api_client "https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/services/api.js"
click node_api_app "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/app.js"
click node_book_routes "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/routes/book.routes.js"
click node_chat_routes "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/routes/chat.routes.js"
click node_upload_controller "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/controllers/pdf.controller.js"
click node_book_service "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/books.service.js"
click node_worker "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/workers/ingest-worker.js"
click node_pdf_extract "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/utils/pdf-extractor.js"
click node_chunking "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/chunk.service.js"
click node_pdf_pages "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/pdf.service.js"
click node_summaries "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/summary.service.js"
click node_embedding_client "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/utils/embedding-client.js"
click node_vector_service "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/vector.service.js"
click node_chat_service "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/chat.service.js"
click node_gemini_service "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/gemini.service.js"
click node_usage_service "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/usage.service.js"
click node_pdf_storage "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/utils/file-storage.js"
click node_database "https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/db.js"

classDef toneNeutral fill:#f8fafc,stroke:#334155,stroke-width:1.5px,color:#0f172a
classDef toneBlue fill:#dbeafe,stroke:#2563eb,stroke-width:1.5px,color:#172554
classDef toneAmber fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f
classDef toneMint fill:#dcfce7,stroke:#16a34a,stroke-width:1.5px,color:#14532d
classDef toneRose fill:#ffe4e6,stroke:#e11d48,stroke-width:1.5px,color:#881337
classDef toneIndigo fill:#e0e7ff,stroke:#4f46e5,stroke-width:1.5px,color:#312e81
classDef toneTeal fill:#ccfbf1,stroke:#0f766e,stroke-width:1.5px,color:#134e4a
class node_book_pages,node_upload_page,node_uploader,node_chat_page,node_chat_ui,node_book_panel,node_api_client toneBlue
class node_api_app,node_book_routes,node_chat_routes,node_upload_controller,node_book_service toneAmber
class node_worker,node_pdf_extract,node_chunking,node_pdf_pages,node_summaries,node_gemini_api toneMint
class node_embedding_client,node_vector_service,node_chat_service,node_gemini_service toneRose
class node_usage_service,node_pdf_storage,node_database,node_reader toneIndigo
```

## Components

### Browser application

- [Book pages](https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/pages/HomePage.jsx): `client/src/pages/HomePage.jsx`
- [Upload page](https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/pages/UploadPage.jsx): `client/src/pages/UploadPage.jsx`
- [PDF uploader](https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/components/BookUploader.jsx): `client/src/components/BookUploader.jsx`
- [Chat page](https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/pages/ChatPage.jsx): `client/src/pages/ChatPage.jsx`
- [Chat interface](https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/components/Chat.jsx): `client/src/components/Chat.jsx`
- [Book inspection](https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/components/SidePanel/SidePanel.jsx): `client/src/components/SidePanel/SidePanel.jsx`
- [API client](https://github.com/pradeep-psy/book-rag-pp/blob/master/client/src/services/api.js): `client/src/services/api.js`

### API layer

- [HTTP application](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/app.js): `server/src/app.js`
- [Book routes](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/routes/book.routes.js): `server/src/routes/book.routes.js`
- [Chat routes](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/routes/chat.routes.js): `server/src/routes/chat.routes.js`
- [Upload controller](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/controllers/pdf.controller.js): `server/src/controllers/pdf.controller.js`
- [Book management](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/books.service.js): `server/src/services/books.service.js`

### PDF ingestion

- [Ingestion worker](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/workers/ingest-worker.js): `server/src/workers/ingest-worker.js`
- [PDF extraction](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/utils/pdf-extractor.js): `server/src/utils/pdf-extractor.js`
- [Text chunking](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/chunk.service.js): `server/src/services/chunk.service.js`
- [Page records](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/pdf.service.js): `server/src/services/pdf.service.js`
- [Page summaries](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/summary.service.js): `server/src/services/summary.service.js`

### Chat and retrieval

- [Embedding client](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/utils/embedding-client.js): `server/src/utils/embedding-client.js`
- [Vector retrieval](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/vector.service.js): `server/src/services/vector.service.js`
- [Question answering](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/chat.service.js): `server/src/services/chat.service.js`
- [Text generation](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/gemini.service.js): `server/src/services/gemini.service.js`

### Storage and usage

- [Usage accounting](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/services/usage.service.js): `server/src/services/usage.service.js`
- [PDF file storage](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/utils/file-storage.js): `server/src/utils/file-storage.js`
- [PostgreSQL](https://github.com/pradeep-psy/book-rag-pp/blob/master/server/src/db.js): `server/src/db.js`

### Other components

- **Reader**
- **Gemini API**

## Connections

- Reader → Book pages: browses
- Reader → Upload page: uploads
- Reader → Chat page: opens book
- Upload page → PDF uploader: renders (evidence: `client/src/pages/UploadPage.jsx`)
- PDF uploader → API client: submits PDF
- Book pages → API client: loads books (evidence: `client/src/pages/HomePage.jsx`)
- Chat page → API client: requests chat data (evidence: `client/src/pages/ChatPage.jsx`)
- Chat page → Chat interface: renders (evidence: `client/src/pages/ChatPage.jsx`)
- Chat page → Book inspection: renders (evidence: `client/src/pages/ChatPage.jsx`)
- API client → HTTP application: calls API (evidence: `client/src/services/api.js`)
- HTTP application → Book routes: mounts (evidence: `server/src/app.js`)
- HTTP application → Chat routes: mounts (evidence: `server/src/app.js`)
- Book routes → Upload controller: routes upload (evidence: `server/src/routes/book.routes.js`)
- Book routes → Book management: calls (evidence: `server/src/routes/book.routes.js`)
- Upload controller → PDF file storage: saves PDF (evidence: `server/src/controllers/pdf.controller.js`)
- Upload controller → Page records: queues ingestion (evidence: `server/src/controllers/pdf.controller.js`)
- Chat routes → Question answering: dispatches (evidence: `server/src/routes/chat.routes.js`)
- Ingestion worker → PDF file storage: reads PDF (evidence: `server/src/workers/ingest-worker.js`)
- Ingestion worker → PDF extraction: extracts (evidence: `server/src/workers/ingest-worker.js`)
- Ingestion worker → Text chunking: chunks text (evidence: `server/src/workers/ingest-worker.js`)
- Ingestion worker → Page records: writes pages (evidence: `server/src/workers/ingest-worker.js`)
- Ingestion worker → Embedding client: embeds chunks (evidence: `server/src/workers/ingest-worker.js`)
- Ingestion worker → Vector retrieval: inserts chunks (evidence: `server/src/workers/ingest-worker.js`)
- Ingestion worker → Page summaries: creates summaries (evidence: `server/src/workers/ingest-worker.js`)
- Ingestion worker → Usage accounting: records usage (evidence: `server/src/workers/ingest-worker.js`)
- Ingestion worker → PostgreSQL: updates jobs (evidence: `server/src/workers/ingest-worker.js`)
- Question answering → Embedding client: embeds query (evidence: `server/src/services/chat.service.js`)
- Question answering → Vector retrieval: searches passages (evidence: `server/src/services/chat.service.js`)
- Question answering → Text generation: generates answer (evidence: `server/src/services/chat.service.js`)
- Question answering → Usage accounting: records cost (evidence: `server/src/services/chat.service.js`)
- Question answering → PostgreSQL: reads and saves (evidence: `server/src/services/chat.service.js`)
- Embedding client → Gemini API: requests embeddings (evidence: `server/src/utils/embedding-client.js`)
- Text generation → Gemini API: generates text
