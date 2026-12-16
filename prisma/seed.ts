import "dotenv/config";
import { createHash } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  ApplicationStatus,
  Category,
  DocumentStatus,
  DocumentType,
  EmploymentType,
  LoanType,
  PaymentMethod,
  Role,
  TransactionSource,
  TransactionType,
} from "../src/generated/prisma/enums";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL must be set to run prisma/seed.ts");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

function buildSeedFingerprint(
  userId: string,
  dateIso: string,
  amount: string,
  type: TransactionType,
  description: string,
  idx: number
): string {
  return createHash("sha256")
    .update(`seed|${userId}|${dateIso}|${amount}|${type}|${description}|${idx}`)
    .digest("hex");
}

interface SeedTxnTemplate {
  description: string;
  category: Category;
  type: TransactionType;
  method: PaymentMethod;
  amount: string;
  isOwnTransfer?: boolean;
}

const MONTHLY_EXPENSE_TEMPLATES: SeedTxnTemplate[] = [
  { description: "Apartment Rent - Bengaluru", category: Category.RENT, type: TransactionType.EXPENSE, method: PaymentMethod.BANK_TRANSFER, amount: "24000.00" },
  { description: "HDFC Auto Loan EMI", category: Category.EMI, type: TransactionType.EXPENSE, method: PaymentMethod.BANK_TRANSFER, amount: "11250.00" },
  { description: "BESCOM Electricity Bill", category: Category.ELECTRICITY_BILLS, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "1840.00" },
  { description: "Airtel Fiber Broadband", category: Category.ELECTRICITY_BILLS, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "999.00" },
  { description: "Swiggy Food Order", category: Category.FOOD, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "485.00" },
  { description: "Zomato Dinner", category: Category.FOOD, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "640.00" },
  { description: "BigBasket Groceries", category: Category.FOOD, type: TransactionType.EXPENSE, method: PaymentMethod.CARD, amount: "2350.00" },
  { description: "Third Wave Coffee", category: Category.FOOD, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "320.00" },
  { description: "Uber Ride Indiranagar", category: Category.TRAVEL, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "290.00" },
  { description: "IndianOil Fuel Station", category: Category.TRAVEL, type: TransactionType.EXPENSE, method: PaymentMethod.CARD, amount: "1800.00" },
  { description: "Namma Metro Card Topup", category: Category.TRAVEL, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "500.00" },
  { description: "Amazon India Order", category: Category.SHOPPING, type: TransactionType.EXPENSE, method: PaymentMethod.CARD, amount: "1699.00" },
  { description: "Flipkart Home Essentials", category: Category.SHOPPING, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "1249.00" },
  { description: "Apollo Pharmacy", category: Category.MEDICAL, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "760.00" },
  { description: "Udemy Technical Course", category: Category.EDUCATION, type: TransactionType.EXPENSE, method: PaymentMethod.CARD, amount: "549.00" },
  { description: "Local Supermarket Cash", category: Category.FOOD, type: TransactionType.EXPENSE, method: PaymentMethod.CASH, amount: "450.00" },
  { description: "Weekend Movie & Snacks", category: Category.OTHER, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "880.00" },
  { description: "Cafe & Bakery", category: Category.FOOD, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "275.00" },
  { description: "Mobile Prepaid Recharge", category: Category.ELECTRICITY_BILLS, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "299.00" },
  { description: "Health Checkup Clinic", category: Category.MEDICAL, type: TransactionType.EXPENSE, method: PaymentMethod.CARD, amount: "1450.00" },
  { description: "Auto Rickshaw Cash", category: Category.TRAVEL, type: TransactionType.EXPENSE, method: PaymentMethod.CASH, amount: "160.00" },
  { description: "Self Transfer to Savings Account", category: Category.OTHER, type: TransactionType.EXPENSE, method: PaymentMethod.BANK_TRANSFER, amount: "10000.00", isOwnTransfer: true },
];

const FREELANCER_EXPENSE_TEMPLATES: SeedTxnTemplate[] = [
  { description: "Studio Apartment Rent - Pune", category: Category.RENT, type: TransactionType.EXPENSE, method: PaymentMethod.BANK_TRANSFER, amount: "18500.00" },
  { description: "MSEDCL Electricity Bill", category: Category.ELECTRICITY_BILLS, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "1420.00" },
  { description: "JioFiber Internet", category: Category.ELECTRICITY_BILLS, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "899.00" },
  { description: "Swiggy Lunch", category: Category.FOOD, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "380.00" },
  { description: "DMart Groceries", category: Category.FOOD, type: TransactionType.EXPENSE, method: PaymentMethod.CARD, amount: "2150.00" },
  { description: "Ola Cab Airport", category: Category.TRAVEL, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "620.00" },
  { description: "IRCTC Train Ticket", category: Category.TRAVEL, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "945.00" },
  { description: "Amazon Workspace Gear", category: Category.SHOPPING, type: TransactionType.EXPENSE, method: PaymentMethod.CARD, amount: "2499.00" },
  { description: "MedPlus Pharmacy", category: Category.MEDICAL, type: TransactionType.EXPENSE, method: PaymentMethod.UPI, amount: "510.00" },
  { description: "Coursera Certification", category: Category.EDUCATION, type: TransactionType.EXPENSE, method: PaymentMethod.CARD, amount: "3200.00" },
];

async function main() {
  const adminHash = await bcrypt.hash("AdminDemo123!", 12);
  const userHash = await bcrypt.hash("UserDemo123!", 12);

  const admin = await prisma.user.upsert({
    where: { email: "admin@loanwise.demo" },
    update: { name: "Meera Krishnan", role: Role.ADMIN },
    create: {
      name: "Meera Krishnan",
      email: "admin@loanwise.demo",
      passwordHash: adminHash,
      role: Role.ADMIN,
      profile: {
        create: {
          city: "Mumbai",
          employmentType: EmploymentType.SALARIED,
          employerName: "LoanWise Operations",
          consentFinancialProcessing: true,
          consentAcceptedAt: new Date(),
        },
      },
    },
  });

  const user1 = await prisma.user.upsert({
    where: { email: "aarav@loanwise.demo" },
    update: { name: "Aarav Sharma" },
    create: {
      name: "Aarav Sharma",
      email: "aarav@loanwise.demo",
      passwordHash: userHash,
      role: Role.USER,
      profile: {
        create: {
          phone: "9876543210",
          city: "Bengaluru",
          dateOfBirth: new Date("1994-06-15T00:00:00.000Z"),
          employmentType: EmploymentType.SALARIED,
          employerName: "Apex Software India Pvt Ltd",
          monthlyIncome: "95000.00",
          existingMonthlyEmi: "11250.00",
          otherMonthlyObligations: "3500.00",
          consentFinancialProcessing: true,
          consentAcceptedAt: new Date(),
        },
      },
    },
  });

  const user2 = await prisma.user.upsert({
    where: { email: "priya@loanwise.demo" },
    update: { name: "Priya Nair" },
    create: {
      name: "Priya Nair",
      email: "priya@loanwise.demo",
      passwordHash: userHash,
      role: Role.USER,
      profile: {
        create: {
          phone: "9820112233",
          city: "Pune",
          dateOfBirth: new Date("1996-11-04T00:00:00.000Z"),
          employmentType: EmploymentType.FREELANCER,
          employerName: "Independent Design Studio",
          monthlyIncome: "72000.00",
          existingMonthlyEmi: "0.00",
          otherMonthlyObligations: "2000.00",
          consentFinancialProcessing: true,
          consentAcceptedAt: new Date(),
        },
      },
    },
  });

  // Build ~205 fictional transactions over the last 6 months
  const now = new Date();
  const baseYear = now.getUTCFullYear();
  const baseMonth = now.getUTCMonth();

  const txnRows: Array<{
    userId: string;
    amount: string;
    transactionType: TransactionType;
    category: Category;
    paymentMethod: PaymentMethod;
    source: TransactionSource;
    description: string;
    transactionDate: Date;
    isOwnAccountTransfer: boolean;
    fingerprint: string;
  }> = [];

  for (let mOffset = 5; mOffset >= 0; mOffset -= 1) {
    const monthStart = new Date(Date.UTC(baseYear, baseMonth - mOffset, 1));
    const y = monthStart.getUTCFullYear();
    const m = monthStart.getUTCMonth();

    // User 1: Monthly salary + 22 expense/transfer entries per month = 138 transactions
    const salaryDate = new Date(Date.UTC(y, m, 1, 9, 30));
    const salaryIso = salaryDate.toISOString().slice(0, 10);
    txnRows.push({
      userId: user1.id,
      amount: "95000.00",
      transactionType: TransactionType.INCOME,
      category: Category.SALARY,
      paymentMethod: PaymentMethod.BANK_TRANSFER,
      source: TransactionSource.MANUAL,
      description: "Monthly Salary - Apex Software India",
      transactionDate: salaryDate,
      isOwnAccountTransfer: false,
      fingerprint: buildSeedFingerprint(
        user1.id,
        salaryIso,
        "95000.00",
        TransactionType.INCOME,
        "Monthly Salary - Apex Software India",
        mOffset
      ),
    });

    MONTHLY_EXPENSE_TEMPLATES.forEach((tpl, idx) => {
      const day = Math.min(28, 2 + idx);
      const dt = new Date(Date.UTC(y, m, day, 12, 15));
      const iso = dt.toISOString().slice(0, 10);
      txnRows.push({
        userId: user1.id,
        amount: tpl.amount,
        transactionType: tpl.type,
        category: tpl.category,
        paymentMethod: tpl.method,
        source: idx % 3 === 0 ? TransactionSource.IMPORT : TransactionSource.MANUAL,
        description: tpl.description,
        transactionDate: dt,
        isOwnAccountTransfer: Boolean(tpl.isOwnTransfer),
        fingerprint: buildSeedFingerprint(
          user1.id,
          iso,
          tpl.amount,
          tpl.type,
          tpl.description,
          idx
        ),
      });
    });

    // User 2: Freelance credits + 10 expense entries per month = 72 transactions (total ~210)
    const freelanceDate = new Date(Date.UTC(y, m, 4, 11, 0));
    const freelanceIso = freelanceDate.toISOString().slice(0, 10);
    txnRows.push({
      userId: user2.id,
      amount: mOffset % 2 === 0 ? "76000.00" : "68000.00",
      transactionType: TransactionType.INCOME,
      category: Category.FREELANCE_INCOME,
      paymentMethod: PaymentMethod.BANK_TRANSFER,
      source: TransactionSource.MANUAL,
      description: "Client Retainer - UI Design Sprint",
      transactionDate: freelanceDate,
      isOwnAccountTransfer: false,
      fingerprint: buildSeedFingerprint(
        user2.id,
        freelanceIso,
        mOffset % 2 === 0 ? "76000.00" : "68000.00",
        TransactionType.INCOME,
        "Client Retainer - UI Design Sprint",
        mOffset
      ),
    });

    const bonusDate = new Date(Date.UTC(y, m, 18, 16, 0));
    txnRows.push({
      userId: user2.id,
      amount: "12000.00",
      transactionType: TransactionType.INCOME,
      category: Category.BUSINESS_INCOME,
      paymentMethod: PaymentMethod.UPI,
      source: TransactionSource.MANUAL,
      description: "Design Consultation Workshop",
      transactionDate: bonusDate,
      isOwnAccountTransfer: false,
      fingerprint: buildSeedFingerprint(
        user2.id,
        bonusDate.toISOString().slice(0, 10),
        "12000.00",
        TransactionType.INCOME,
        "Design Consultation Workshop",
        mOffset
      ),
    });

    FREELANCER_EXPENSE_TEMPLATES.forEach((tpl, idx) => {
      const day = Math.min(28, 3 + idx * 2);
      const dt = new Date(Date.UTC(y, m, day, 14, 0));
      txnRows.push({
        userId: user2.id,
        amount: tpl.amount,
        transactionType: tpl.type,
        category: tpl.category,
        paymentMethod: tpl.method,
        source: TransactionSource.MANUAL,
        description: tpl.description,
        transactionDate: dt,
        isOwnAccountTransfer: false,
        fingerprint: buildSeedFingerprint(
          user2.id,
          dt.toISOString().slice(0, 10),
          tpl.amount,
          tpl.type,
          tpl.description,
          idx
        ),
      });
    });
  }

  await prisma.transaction.createMany({
    data: txnRows,
    skipDuplicates: true,
  });

  // Seed 3 loan applications in different statuses if none exist yet
  const existingApps = await prisma.loanApplication.count();
  if (existingApps === 0) {
    await prisma.loanApplication.create({
      data: {
        userId: user1.id,
        loanType: LoanType.PERSONAL,
        lenderName: "Axis Bank",
        requestedAmount: "500000.00",
        interestRate: "11.50",
        tenureMonths: 36,
        applicationDate: new Date(Date.UTC(baseYear, baseMonth, 2)),
        applicationReference: "LW-APP-2026-001",
        status: ApplicationStatus.SUBMITTED,
        documents: {
          create: [
            {
              userId: user1.id,
              documentType: DocumentType.IDENTITY_PROOF,
              status: DocumentStatus.UPLOADED,
              fileName: "pan-card-sample.pdf",
              mimeType: "application/pdf",
              sizeBytes: 124500,
              uploadedAt: new Date(),
            },
            {
              userId: user1.id,
              documentType: DocumentType.SALARY_SLIP,
              status: DocumentStatus.PENDING,
            },
          ],
        },
        history: {
          create: [
            {
              fromStatus: null,
              toStatus: ApplicationStatus.DRAFT,
              changedById: user1.id,
              changedByRole: Role.USER,
              comment: "Application draft created",
            },
            {
              fromStatus: ApplicationStatus.DRAFT,
              toStatus: ApplicationStatus.SUBMITTED,
              changedById: user1.id,
              changedByRole: Role.USER,
              comment: "Submitted for review",
            },
          ],
        },
      },
    });

    await prisma.loanApplication.create({
      data: {
        userId: user1.id,
        loanType: LoanType.HOME,
        lenderName: "SBI Home Finance",
        requestedAmount: "4500000.00",
        interestRate: "8.65",
        tenureMonths: 240,
        applicationDate: new Date(Date.UTC(baseYear, baseMonth - 1, 14)),
        applicationReference: "LW-APP-2026-002",
        status: ApplicationStatus.UNDER_REVIEW,
        reviewComment: "Income slips verified; bank statement check in progress.",
        documents: {
          create: [
            {
              userId: user1.id,
              documentType: DocumentType.IDENTITY_PROOF,
              status: DocumentStatus.VERIFIED,
              fileName: "aadhaar-masked-sample.pdf",
              mimeType: "application/pdf",
              sizeBytes: 210400,
              uploadedAt: new Date(),
            },
            {
              userId: user1.id,
              documentType: DocumentType.SALARY_SLIP,
              status: DocumentStatus.VERIFIED,
              fileName: "salary-slips-3m.pdf",
              mimeType: "application/pdf",
              sizeBytes: 342000,
              uploadedAt: new Date(),
            },
            {
              userId: user1.id,
              documentType: DocumentType.BANK_STATEMENT,
              status: DocumentStatus.UPLOADED,
              fileName: "hdfc-6m-statement.pdf",
              mimeType: "application/pdf",
              sizeBytes: 512000,
              uploadedAt: new Date(),
            },
          ],
        },
        history: {
          create: [
            {
              fromStatus: null,
              toStatus: ApplicationStatus.DRAFT,
              changedById: user1.id,
              changedByRole: Role.USER,
              comment: "Home loan draft created",
            },
            {
              fromStatus: ApplicationStatus.DRAFT,
              toStatus: ApplicationStatus.SUBMITTED,
              changedById: user1.id,
              changedByRole: Role.USER,
              comment: "Submitted with KYC & income documents",
            },
            {
              fromStatus: ApplicationStatus.SUBMITTED,
              toStatus: ApplicationStatus.UNDER_REVIEW,
              changedById: admin.id,
              changedByRole: Role.ADMIN,
              comment: "Assigned for underwriting review",
            },
          ],
        },
      },
    });

    const approvedApp = await prisma.loanApplication.create({
      data: {
        userId: user2.id,
        loanType: LoanType.EDUCATION,
        lenderName: "HDFC Credila",
        requestedAmount: "800000.00",
        interestRate: "9.75",
        tenureMonths: 60,
        applicationDate: new Date(Date.UTC(baseYear, baseMonth - 2, 8)),
        applicationReference: "LW-APP-2026-003",
        status: ApplicationStatus.APPROVED,
        reviewComment: "All required documents verified and eligibility criteria met.",
        documents: {
          create: [
            {
              userId: user2.id,
              documentType: DocumentType.IDENTITY_PROOF,
              status: DocumentStatus.VERIFIED,
              fileName: "priya-pan-sample.pdf",
              mimeType: "application/pdf",
              sizeBytes: 118000,
              uploadedAt: new Date(),
            },
            {
              userId: user2.id,
              documentType: DocumentType.BANK_STATEMENT,
              status: DocumentStatus.VERIFIED,
              fileName: "priya-bank-6m.pdf",
              mimeType: "application/pdf",
              sizeBytes: 420000,
              uploadedAt: new Date(),
            },
          ],
        },
        history: {
          create: [
            {
              fromStatus: null,
              toStatus: ApplicationStatus.DRAFT,
              changedById: user2.id,
              changedByRole: Role.USER,
              comment: "Education loan draft started",
            },
            {
              fromStatus: ApplicationStatus.DRAFT,
              toStatus: ApplicationStatus.SUBMITTED,
              changedById: user2.id,
              changedByRole: Role.USER,
              comment: "Submitted for verification",
            },
            {
              fromStatus: ApplicationStatus.SUBMITTED,
              toStatus: ApplicationStatus.UNDER_REVIEW,
              changedById: admin.id,
              changedByRole: Role.ADMIN,
              comment: "Started document review",
            },
            {
              fromStatus: ApplicationStatus.UNDER_REVIEW,
              toStatus: ApplicationStatus.APPROVED,
              changedById: admin.id,
              changedByRole: Role.ADMIN,
              comment: "Approved after verifying bank statements and KYC.",
            },
          ],
        },
      },
    });

    await prisma.notification.create({
      data: {
        userId: user2.id,
        title: "Application Approved",
        message: "Your HDFC Credila education loan application (LW-APP-2026-003) has been approved.",
        link: `/applications/${approvedApp.id}`,
      },
    });
  }

  console.log(
    `Seed completed: admin (${admin.email}), users (${user1.email}, ${user2.email}), ${txnRows.length} transactions checked.`
  );
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

