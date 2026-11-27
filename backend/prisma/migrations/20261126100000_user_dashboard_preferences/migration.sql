CREATE TYPE "DashboardPreset" AS ENUM ('CALCULATION', 'ACCOUNTING', 'TECHNICAL_DRAWING', 'WORKFORCE_PLANNING', 'MANAGEMENT');

CREATE TABLE "UserDashboardPreference" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "preset" "DashboardPreset" NOT NULL DEFAULT 'MANAGEMENT',
  "cards" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "UserDashboardPreference_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "UserDashboardPreference_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "UserDashboardPreference_organizationId_userId_fkey"
    FOREIGN KEY ("organizationId", "userId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "UserDashboardPreference_organizationId_userId_key" ON "UserDashboardPreference"("organizationId", "userId");
