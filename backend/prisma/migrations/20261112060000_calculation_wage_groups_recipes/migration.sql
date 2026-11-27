CREATE TYPE "WageGroupCategory" AS ENUM ('HELPER', 'JOURNEYMAN', 'MASTER', 'WORKSHOP', 'MONTAGE', 'OTHER');
CREATE TYPE "RecipeComponentKind" AS ENUM ('LABOR', 'MATERIAL', 'EQUIPMENT', 'SUBCONTRACTOR', 'SETUP_FREIGHT');

CREATE TABLE "CommercialWageGroup" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" "WageGroupCategory" NOT NULL DEFAULT 'JOURNEYMAN',
  "hourlyCostRate" DECIMAL(12, 2) NOT NULL,
  "overheadPercent" DECIMAL(6, 2) NOT NULL DEFAULT 0,
  "hourlySellRate" DECIMAL(12, 2) NOT NULL,
  "validFrom" DATE,
  "validTo" DATE,
  "sourceNote" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CommercialWageGroup_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommercialWageGroup_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CommercialWageGroup_organizationId_code_key" ON "CommercialWageGroup"("organizationId", "code");
CREATE UNIQUE INDEX "CommercialWageGroup_organizationId_id_key" ON "CommercialWageGroup"("organizationId", "id");
CREATE INDEX "CommercialWageGroup_organizationId_active_category_idx" ON "CommercialWageGroup"("organizationId", "active", "category");

CREATE TABLE "CommercialServiceRecipe" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "positionTitle" VARCHAR(150),
  "description" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "taxRate" DECIMAL(5, 2) NOT NULL DEFAULT 19,
  "validFrom" DATE,
  "validTo" DATE,
  "sourceNote" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CommercialServiceRecipe_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommercialServiceRecipe_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CommercialServiceRecipe_organizationId_code_key" ON "CommercialServiceRecipe"("organizationId", "code");
CREATE UNIQUE INDEX "CommercialServiceRecipe_organizationId_id_key" ON "CommercialServiceRecipe"("organizationId", "id");
CREATE INDEX "CommercialServiceRecipe_organizationId_active_idx" ON "CommercialServiceRecipe"("organizationId", "active");

CREATE TABLE "CommercialServiceRecipeItem" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "recipeId" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "kind" "RecipeComponentKind" NOT NULL,
  "wageGroupId" TEXT,
  "wageGroupVersion" INTEGER,
  "positionTemplateId" TEXT,
  "positionTemplateVersion" INTEGER,
  "description" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "quantity" DECIMAL(14, 4) NOT NULL,
  "costUnitPrice" DECIMAL(14, 4) NOT NULL,
  "sellUnitPrice" DECIMAL(14, 4) NOT NULL,
  "isOneTimeSetup" BOOLEAN NOT NULL DEFAULT false,
  "sourceNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CommercialServiceRecipeItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommercialServiceRecipeItem_recipe_fkey" FOREIGN KEY ("organizationId", "recipeId") REFERENCES "CommercialServiceRecipe"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CommercialServiceRecipeItem_wageGroup_fkey" FOREIGN KEY ("organizationId", "wageGroupId") REFERENCES "CommercialWageGroup"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CommercialServiceRecipeItem_positionTemplate_fkey" FOREIGN KEY ("organizationId", "positionTemplateId") REFERENCES "CommercialPositionTemplate"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CommercialServiceRecipeItem_organizationId_recipeId_position_key" ON "CommercialServiceRecipeItem"("organizationId", "recipeId", "position");
CREATE INDEX "CommercialServiceRecipeItem_organizationId_recipeId_idx" ON "CommercialServiceRecipeItem"("organizationId", "recipeId");
