-- Immutable SQL for InitialSchema1796400000000, not a standalone initdb script.
-- TypeORM executes it and records migration history in the same transaction.

CREATE TYPE "users_role_enum" AS ENUM ('USER', 'ADMIN');
CREATE TYPE "jobs_inputtype_enum" AS ENUM ('TEXT', 'LINK');
CREATE TYPE "project_recommendations_difficultylevel_enum"
    AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED');

CREATE TABLE "users" (
    "userId" SERIAL NOT NULL,
    "username" character varying NOT NULL,
    "role" "users_role_enum" NOT NULL DEFAULT 'USER',
    "email" character varying NOT NULL,
    "profileDetails" jsonb,
    "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT "PK_8bf09ba754322ab9c22a215c919" PRIMARY KEY ("userId"),
    CONSTRAINT "UQ_fe0bb3f6520ee0469504521e710" UNIQUE ("username"),
    CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email")
);

CREATE TABLE "jobs" (
    "jobId" SERIAL NOT NULL,
    "userId" integer NOT NULL,
    "inputType" "jobs_inputtype_enum" NOT NULL,
    "jobTitle" character varying(255),
    "jobText" text,
    "jobLink" character varying,
    "companyName" character varying,
    "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT "PK_ce6c8db67772883c51997dca2e9" PRIMARY KEY ("jobId"),
    CONSTRAINT "CHK_122d186bf30a6e1b2121fc5b82" CHECK (
        ("inputType" = 'TEXT' AND "jobText" IS NOT NULL AND "jobLink" IS NULL) OR
        ("inputType" = 'LINK' AND "jobLink" IS NOT NULL AND "jobText" IS NULL)
    ),
    CONSTRAINT "FK_79ae682707059d5f7655db4212a" FOREIGN KEY ("userId")
        REFERENCES "users" ("userId") ON DELETE CASCADE
);

CREATE TABLE "analyses" (
    "analysisId" SERIAL NOT NULL,
    "jobId" integer NOT NULL,
    "jobTitle" character varying NOT NULL,
    "companyName" character varying,
    "strongPoints" jsonb NOT NULL DEFAULT '[]',
    "weakPoints" jsonb NOT NULL DEFAULT '[]',
    "roleDirection" character varying,
    "skills" jsonb NOT NULL DEFAULT '[]',
    "tools" jsonb NOT NULL DEFAULT '[]',
    "cloudPlatforms" jsonb NOT NULL DEFAULT '[]',
    "databases" jsonb NOT NULL DEFAULT '[]',
    "frameworks" jsonb NOT NULL DEFAULT '[]',
    "baselineInterviewChancePercent" double precision NOT NULL,
    "seniority" character varying,
    "domain" character varying,
    "extractedKeywords" jsonb,
    "fullResponse" jsonb,
    "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT "PK_0ccdb21a620343005bd91e9dcc3" PRIMARY KEY ("analysisId"),
    CONSTRAINT "UQ_395e3299d89b00f5e788d5c2e4c" UNIQUE ("jobId"),
    CONSTRAINT "REL_395e3299d89b00f5e788d5c2e4" UNIQUE ("jobId"),
    CONSTRAINT "FK_395e3299d89b00f5e788d5c2e4c" FOREIGN KEY ("jobId")
        REFERENCES "jobs" ("jobId") ON DELETE CASCADE
);

COMMENT ON COLUMN "analyses"."fullResponse"
    IS 'Complete JobAnalysisResponse object from AI orchestrator';

CREATE TABLE "project_recommendations" (
    "recommendationId" SERIAL NOT NULL,
    "analysisId" integer NOT NULL,
    "title" character varying NOT NULL,
    "description" text NOT NULL,
    "difficultyLevel" "project_recommendations_difficultylevel_enum" NOT NULL,
    "timeline" character varying NOT NULL,
    "techStack" jsonb NOT NULL DEFAULT '[]',
    "skills" jsonb NOT NULL DEFAULT '[]',
    "milestones" jsonb NOT NULL DEFAULT '[]',
    "cvPoints" jsonb NOT NULL DEFAULT '[]',
    "improvedInterviewChancePercent" double precision NOT NULL,
    "displayOrder" integer NOT NULL,
    CONSTRAINT "PK_24f09653b36799a05d017c7c81c" PRIMARY KEY ("recommendationId"),
    CONSTRAINT "FK_f75125c73430bcd620d01d6915a" FOREIGN KEY ("analysisId")
        REFERENCES "analyses" ("analysisId") ON DELETE CASCADE
);

CREATE TABLE "password_credentials" (
    "credentialId" SERIAL NOT NULL,
    "userId" integer NOT NULL,
    "passwordHash" character varying NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT "PK_f5bc4bc3054e1f38fdfcc5a842d" PRIMARY KEY ("credentialId"),
    CONSTRAINT "UQ_71180e99b302619fd5cbd0c275a" UNIQUE ("userId"),
    CONSTRAINT "REL_71180e99b302619fd5cbd0c275" UNIQUE ("userId"),
    CONSTRAINT "FK_71180e99b302619fd5cbd0c275a" FOREIGN KEY ("userId")
        REFERENCES "users" ("userId") ON DELETE CASCADE
);

CREATE TABLE "auth_accounts" (
    "accountId" SERIAL NOT NULL,
    "userId" integer NOT NULL,
    "provider" character varying NOT NULL,
    "providerUserId" character varying NOT NULL,
    "providerEmail" character varying NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT "PK_cbc34cd171500d5bdae16b8cf9f" PRIMARY KEY ("accountId"),
    CONSTRAINT "FK_e9b58c75aefe162ac7c026b761a" FOREIGN KEY ("userId")
        REFERENCES "users" ("userId") ON DELETE CASCADE
);
CREATE INDEX "IDX_auth_accounts_userId" ON "auth_accounts" ("userId");
CREATE UNIQUE INDEX "IDX_auth_accounts_provider_providerUserId"
    ON "auth_accounts" ("provider", "providerUserId");

CREATE TABLE "oauth_login_attempts" (
    "attemptId" SERIAL NOT NULL,
    "stateHash" character varying NOT NULL,
    "nonce" character varying NOT NULL,
    "codeVerifier" character varying NOT NULL,
    "expiresAt" TIMESTAMP NOT NULL,
    "usedAt" TIMESTAMP,
    "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT "PK_e0f0dfaf6b81f4019aa21747c05" PRIMARY KEY ("attemptId")
);
CREATE UNIQUE INDEX "IDX_oauth_login_attempts_stateHash"
    ON "oauth_login_attempts" ("stateHash");
