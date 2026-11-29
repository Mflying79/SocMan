-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Post" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "tags" TEXT NOT NULL DEFAULT '',
    "instagramCaption" TEXT NOT NULL DEFAULT '',
    "xText" TEXT NOT NULL DEFAULT '',
    "mediaPath" TEXT,
    "mediaName" TEXT,
    "mediaSize" INTEGER,
    "scheduledAt" DATETIME,
    "remindMinutes" INTEGER,
    "reminderSentAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Post_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Post" ("createdAt", "description", "id", "mediaName", "mediaPath", "mediaSize", "remindMinutes", "reminderSentAt", "scheduledAt", "tags", "title", "updatedAt", "userId") SELECT "createdAt", "description", "id", "mediaName", "mediaPath", "mediaSize", "remindMinutes", "reminderSentAt", "scheduledAt", "tags", "title", "updatedAt", "userId" FROM "Post";
DROP TABLE "Post";
ALTER TABLE "new_Post" RENAME TO "Post";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
