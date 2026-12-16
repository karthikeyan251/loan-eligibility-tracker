import Decimal from "decimal.js";
import { emiInputSchema, type EmiInput } from "@/lib/validators/loan";
import { emiFactor, fixed } from "./emi";

function paymentDate(start: Date, offset: number) {
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth() + offset;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(start.getUTCDate(), lastDay))).toISOString().slice(0, 10);
}

export function amortize(input: EmiInput, start = new Date()) {
  const { principal, annualRate, tenureMonths } = emiInputSchema.parse(input);
  const amount = new Decimal(principal);
  const payment = amount.mul(emiFactor(annualRate, tenureMonths));
  const monthlyRate = new Decimal(annualRate).div(1200);
  let balance = amount;
  let displayedBalance = new Decimal(fixed(amount));
  let displayedTotal = new Decimal(0);

  return Array.from({ length: tenureMonths }, (_, index) => {
    const month = index + 1;
    const opening = displayedBalance;
    const interest = balance.mul(monthlyRate);
    balance = month === tenureMonths ? new Decimal(0) : balance.plus(interest).minus(payment);
    displayedBalance = new Decimal(fixed(balance));
    const principalPaid = opening.minus(displayedBalance);
    const cumulativeInterest = monthlyRate.isZero()
      ? new Decimal(0)
      : new Decimal(fixed(payment.mul(month).minus(amount.minus(balance))));
    const total = new Decimal(fixed(amount)).minus(displayedBalance).plus(cumulativeInterest);
    const paid = total.minus(displayedTotal);
    displayedTotal = total;
    return {
      month, date: paymentDate(start, month), opening: fixed(opening),
      emi: fixed(paid), principalPaid: fixed(principalPaid),
      interestPaid: fixed(paid.minus(principalPaid)), closing: fixed(displayedBalance),
    };
  });
}

export function annualSchedule(schedule: ReturnType<typeof amortize>) {
  const years = [];
  for (let index = 0; index < schedule.length; index += 12) {
    const rows = schedule.slice(index, index + 12);
    const last = rows[rows.length - 1];
    const sum = (key: "emi" | "principalPaid" | "interestPaid") =>
      fixed(rows.reduce((total, row) => total.plus(row[key]), new Decimal(0)));
    years.push({
      month: index / 12 + 1, date: last.date, opening: rows[0].opening, emi: sum("emi"),
      principalPaid: sum("principalPaid"), interestPaid: sum("interestPaid"), closing: last.closing,
    });
  }
  return years;
}
