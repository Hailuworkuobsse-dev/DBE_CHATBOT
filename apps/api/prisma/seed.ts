/**
 * Phase A pilot seed — sample *approved* public knowledge only.
 * Not real DBE policy. Replace with reviewed institutional content before any external use.
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD || 'ChangeMe_Pilot_Admin_1', 12);

  const admin = await prisma.user.upsert({
    where: { email: process.env.SEED_ADMIN_EMAIL || 'admin@dbe.local' },
    update: {},
    create: {
      email: process.env.SEED_ADMIN_EMAIL || 'admin@dbe.local',
      passwordHash,
      displayName: 'Pilot Admin',
      role: 'ADMIN',
      department: 'DIGITAL',
    },
  });

  const reviewerHash = await bcrypt.hash(process.env.SEED_REVIEWER_PASSWORD || 'ChangeMe_Pilot_Reviewer_1', 12);
  await prisma.user.upsert({
    where: { email: process.env.SEED_REVIEWER_EMAIL || 'reviewer@dbe.local' },
    update: {},
    create: {
      email: process.env.SEED_REVIEWER_EMAIL || 'reviewer@dbe.local',
      passwordHash: reviewerHash,
      displayName: 'Pilot Reviewer',
      role: 'REVIEWER',
      department: 'CREDIT',
    },
  });

  // Idempotent sample source
  const existing = await prisma.knowledgeSource.findFirst({
    where: { title: 'DBE Pilot Sample FAQ (Non-Official)' },
  });
  if (existing) {
    console.log('Seed: sample knowledge already present');
    console.log(`Admin user: ${admin.email}`);
    return;
  }

  const source = await prisma.knowledgeSource.create({
    data: {
      title: 'DBE Pilot Sample FAQ (Non-Official)',
      sourceType: 'FAQ',
      authority: 'PILOT_SAMPLE',
      status: 'VERIFIED',
      effectiveFrom: new Date('2024-01-01'),
      effectiveTo: null,
      ownerDept: 'DIGITAL',
    },
  });

  const document = await prisma.document.create({
    data: {
      sourceId: source.id,
      title: 'Sample public financing information',
      mimeType: 'text/plain',
      visibility: 'PUBLIC',
      version: 1,
    },
  });

  const samples = [
    {
      language: 'en',
      text:
        'DBE provides development financing information for eligible projects. Typical product families discussed in public materials include term financing, lease financing for productive assets, and working-capital related facilities subject to eligibility and credit assessment. This sample text is for pilot testing only and is not an official product schedule.',
    },
    {
      language: 'en',
      text:
        'Application process (sample): applicants typically prepare a business plan, financial statements, collateral information where applicable, and identification documents. Exact requirements depend on the product and are confirmed by authorized DBE channels. This assistant does not approve or reject applications.',
    },
    {
      language: 'en',
      text:
        'Lease financing (sample): lease financing may support acquisition of machinery and equipment for productive use. Terms, eligibility, and documentation are product-specific. Always verify with official DBE guidance before making business decisions.',
    },
    {
      language: 'am',
      text:
        'የልማት ባንክ የኢትዮጵያ (ናሙና መረጃ)፡ ባንኩ ለብቁ ፕሮጀክቶች የልማት ፋይናንስ መረጃ ያቀርባል። የቃል ብድር፣ የኪራይ ፋይናንስ እና ተያያዥ አገልግሎቶች በብቁነት እና በብድር ግምገማ ላይ የተመሰረቱ ናቸው። ይህ ጽሑፍ ለሙከራ ብቻ ነው።',
    },
    {
      language: 'am',
      text:
        'የማመልከቻ ሰነዶች (ናሙና)፡ በአጠቃላይ የንግድ እቅድ፣ የፋይናንስ መግለጫዎች እና መለያ ሰነዶች ያስፈልጋሉ። ትክክለኛ መስፈርቶች በምርቱ ይለያያሉ። ይህ ረዳት ብድር አይፈቅድም ወይም አይከለክልም።',
    },
  ];

  for (let i = 0; i < samples.length; i++) {
    await prisma.knowledgeChunk.create({
      data: {
        documentId: document.id,
        chunkIndex: i,
        text: samples[i].text,
        language: samples[i].language,
        sectionTitle: 'Pilot sample',
        approved: true,
      },
    });
  }

  await prisma.auditEvent.create({
    data: {
      actorRef: admin.id,
      action: 'SEED_PILOT',
      resource: 'KnowledgeSource',
      resourceId: source.id,
      metadata: { note: 'Non-official pilot sample only' },
    },
  });

  console.log('Seed complete');
  console.log(`Admin: ${admin.email}`);
  console.log('Sample approved chunks created (EN + AM). Run ingestion reindex after Qdrant is up if using vectors.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
