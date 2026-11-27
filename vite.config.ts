import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "node:fs";

const localOcrAssets = {
  "worker.min.js": path.resolve(
    __dirname,
    "node_modules/tesseract.js/dist/worker.min.js",
  ),
  "tesseract-core-lstm.wasm.js": path.resolve(
    __dirname,
    "node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js",
  ),
  "tesseract-core-simd-lstm.wasm.js": path.resolve(
    __dirname,
    "node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  ),
  "deu.traineddata.gz": path.resolve(
    __dirname,
    "node_modules/@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz",
  ),
} as const;

function localOcrAssetsPlugin(): Plugin {
  return {
    name: "local-ocr-assets",
    configureServer(server) {
      server.middlewares.use("/ocr", (request, response, next) => {
        const fileName = (request.url ?? "").split("?")[0].replace(/^\/+/, "");
        const sourcePath =
          localOcrAssets[fileName as keyof typeof localOcrAssets];
        if (!sourcePath) {
          next();
          return;
        }
        response.statusCode = 200;
        response.setHeader(
          "Content-Type",
          fileName.endsWith(".gz") ? "application/gzip" : "text/javascript",
        );
        response.end(fs.readFileSync(sourcePath));
      });
    },
    generateBundle() {
      Object.entries(localOcrAssets).forEach(([fileName, sourcePath]) => {
        this.emitFile({
          type: "asset",
          fileName: `ocr/${fileName}`,
          source: fs.readFileSync(sourcePath),
        });
      });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), localOcrAssetsPlugin()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  // Archived HTML in tmp/release must not become additional development entries.
  optimizeDeps: { entries: ["index.html"] },
  build: {
    chunkSizeWarningLimit: 512,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, "/");
          if (
            normalizedId.endsWith(
              "/src/domain/workforceCapacityNormalization.ts",
            ) ||
            normalizedId.endsWith("/src/domain/projectRiskNormalization.ts") ||
            normalizedId.endsWith(
              "/src/domain/projectPlanningNormalization.ts",
            )
          ) {
            return "workspace-normalization";
          }

          if (
            normalizedId.endsWith("/src/domain/quotePipeline.ts") ||
            normalizedId.endsWith("/src/domain/planningApproval.ts") ||
            normalizedId.endsWith("/src/domain/repository.ts") ||
            normalizedId.endsWith("/src/domain/relationships.ts") ||
            normalizedId.endsWith(
              "/src/domain/localStorageWorkspaceRepository.ts",
            ) ||
            normalizedId.endsWith(
              "/src/domain/workspaceEntityRepository.ts",
            ) ||
            normalizedId.endsWith("/src/services/updateDraftGuard.ts") ||
            normalizedId.endsWith(
              "/src/components/UpdateRestartGuardDialog.tsx",
            ) ||
            normalizedId.endsWith("/src/components/search-form.tsx")
          ) {
            return "workspace-domain";
          }

          if (
            normalizedId.endsWith("/src/domain/bankTransactions.ts") ||
            normalizedId.endsWith("/src/domain/bankMatching.ts")
          ) {
            return "workspace-finance";
          }

          if (
            normalizedId.endsWith("/src/domain/appointments.ts") ||
            normalizedId.endsWith("/src/domain/documents.ts") ||
            normalizedId.endsWith("/src/domain/lineItems.ts") ||
            normalizedId.endsWith("/src/domain/invoiceConditions.ts") ||
            normalizedId.endsWith("/src/domain/quoteConditions.ts") ||
            normalizedId.endsWith("/src/domain/postalAddress.ts") ||
            normalizedId.endsWith("/src/domain/projectActuals.ts") ||
            normalizedId.endsWith("/src/domain/projectDirectCosts.ts") ||
            normalizedId.endsWith("/src/domain/eInvoiceReadiness.ts") ||
            normalizedId.endsWith("/src/domain/tenderCalculation.ts") ||
            normalizedId.endsWith("/src/domain/tenderAutomaticCalculation.ts") ||
            normalizedId.endsWith("/src/domain/tenderTechnicalMatch.ts") ||
            normalizedId.endsWith("/src/domain/calculationAssistantDraft.ts") ||
            normalizedId.endsWith("/src/domain/calculationProfile.ts") ||
            normalizedId.endsWith("/src/domain/tenderImportSession.ts") ||
            normalizedId.endsWith("/src/domain/tenderPositionFilter.ts") ||
            normalizedId.endsWith("/src/domain/tenderPlanReview.ts") ||
            normalizedId.endsWith("/src/domain/tenderTabularProfiles.ts") ||
            normalizedId.endsWith("/src/domain/tenderReviewExport.ts") ||
            normalizedId.endsWith("/src/domain/tenderLearning.ts") ||
            normalizedId.endsWith("/src/domain/operations.ts") ||
            normalizedId.endsWith("/src/domain/projectProcurementControlling.ts") ||
            normalizedId.endsWith("/src/domain/operationsWorkspace.ts") ||
            normalizedId.endsWith("/src/domain/executiveDashboard.ts") ||
            normalizedId.endsWith(
              "/src/domain/steeringDashboardNormalization.ts",
            ) ||
            normalizedId.endsWith("/src/domain/quoteProjectConversion.ts") ||
            normalizedId.endsWith(
              "/src/domain/auditedWorkspaceTransaction.ts",
            ) ||
            normalizedId.endsWith(
              "/src/domain/localStorageTransaction.ts",
            ) ||
            normalizedId.endsWith(
              "/src/domain/invoiceAuditConsistency.ts",
            ) ||
            normalizedId.endsWith("/src/domain/documentTemplates.ts") ||
            normalizedId.endsWith("/src/domain/deliverySignature.ts")
          ) {
            return "workspace-business";
          }

          if (!id.includes("node_modules")) {
            return undefined;
          }

          // Match package boundaries rather than every path containing "react".
          // Large optional React consumers must not all join the startup runtime.
          if (/\/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(normalizedId)) {
            return "vendor-motion";
          }
          if (normalizedId.includes("/node_modules/@hello-pangea/dnd/")) {
            return "vendor-dnd";
          }
          if (/\/node_modules\/(react-router|react-router-dom)\//.test(normalizedId)) {
            return "vendor-router";
          }
          if (normalizedId.includes("/node_modules/@tanstack/")) {
            return "vendor-query";
          }
          if (normalizedId.includes("/node_modules/react-day-picker/")) {
            return "vendor-calendar";
          }
          if (normalizedId.includes("/node_modules/react-hook-form/") || normalizedId.includes("/node_modules/@hookform/")) {
            return "vendor-forms";
          }
          if (normalizedId.includes("/node_modules/@supabase/")) {
            return "vendor-supabase";
          }
          if (/\/node_modules\/(date-fns|zod)\//.test(normalizedId)) {
            return "vendor-data-utils";
          }

          if (id.includes("@radix-ui") || id.includes("lucide-react")) {
            // Explicit chunks do not absorb each other's dependencies. React
            // stays in its own runtime instead of forming a UI/runtime cycle.
            return "vendor-ui";
          }

          if (/\/node_modules\/(react|react-dom|scheduler|react-is)\//.test(normalizedId)) {
            return "vendor-react";
          }

          if (id.includes("recharts") || id.includes("d3-")) {
            return "vendor-charts";
          }

          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
    // Prepare the shared entry and stylesheet while the browser connects.
    warmup: { clientFiles: ["./src/main.tsx", "./src/index.css"] },
  },
});
