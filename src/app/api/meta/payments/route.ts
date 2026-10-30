import { NextResponse } from 'next/server';
import { getStoredMetaState } from '@/lib/meta-store';
import { extractWalletBalance, formatCurrency, parseMetaAmount, META_GRAPH_API_VERSION } from '@/lib/meta';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const state = await getStoredMetaState();

    if (!state.connected || !state.accessToken || !state.selectedAccountId) {
      return NextResponse.json({
        connected: false,
        currency: 'INR',
        payments: [],
        summary: {
          totalPaid: 0,
          presentMonthFundsAdded: 0,
          presentMonthDepositCount: 0,
          presentMonthSpend: 0,
          presentMonthName: '',
          totalTransactions: 0,
          successfulCount: 0,
          lastPaymentDate: null,
          lastPaymentAmount: null,
          activePaymentMethod: 'None',
          lifetimeAmountSpent: 0,
          spendCap: null,
        },
      });
    }

    const accountId = state.selectedAccountId;
    const formattedAccountId = accountId.startsWith('act_') ? accountId : `act_${accountId}`;
    const cleanAccountId = accountId.replace('act_', '');
    const accessToken = state.accessToken;

    // Fetch all account activities covering at least 90 days with pagination
    // to guarantee all deposits and billing events for the current month and preceding cycles are captured
    const ninetyDaysAgo = Math.floor((Date.now() - 90 * 86400 * 1000) / 1000);
    const fetchActivitiesPromise = (async () => {
      const all: any[] = [];
      let nextUrl: string | null = `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${formattedAccountId}/activities?since=${ninetyDaysAgo}&fields=event_time,event_type,extra_data,actor_name&limit=100&access_token=${accessToken}`;
      let pages = 0;
      while (nextUrl && pages < 5) {
        pages++;
        try {
          const res: any = await fetch(nextUrl).then((r) => r.json());
          if (!res || !Array.isArray(res.data) || res.data.length === 0) break;
          all.push(...res.data);
          nextUrl = res.paging?.next || null;
        } catch {
          break;
        }
      }
      return all;
    })();

    // 1. Fetch live ad account details (wallet, funding sources, spend)
    // 2. Fetch live account activities (paginated to include all current-month top-ups)
    // 3. Fetch daily insights for itemized day-by-day ad spend charges
    const [accountDetailsRes, rawActivities, insightsRes] = await Promise.all([
      fetch(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${formattedAccountId}?fields=id,account_id,name,currency,balance,spend_cap,amount_spent,is_prepay_account,funding_source_details&access_token=${accessToken}`
      )
        .then((r) => r.json())
        .catch(() => null),
      fetchActivitiesPromise,
      fetch(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${formattedAccountId}/insights?fields=date_start,date_stop,spend,impressions,clicks&time_increment=1&date_preset=maximum&limit=90&access_token=${accessToken}`
      )
        .then((r) => r.json())
        .catch(() => null),
    ]);

    const currency = accountDetailsRes?.currency || state.currency || 'INR';
    const walletBalance = extractWalletBalance(accountDetailsRes);
    const activePaymentMethod =
      accountDetailsRes?.is_prepay_account
        ? 'Meta Prepaid Wallet (UPI / Cards)'
        : (accountDetailsRes?.funding_source_details?.display_string || 'Meta Ad Account');

    const parsedPayments: any[] = [];
    const seenBillingDayKeys = new Set<string>();

    // Process live account activities (funding events and billing charges)
    for (const act of rawActivities) {
      if (!act.event_time) continue;

      let extra: any = {};
      try {
        extra = typeof act.extra_data === 'string' ? JSON.parse(act.extra_data) : act.extra_data || {};
      } catch {
        extra = {};
      }

      const timestamp = new Date(act.event_time).getTime();
      const dateObj = new Date(timestamp);
      const formattedDate = isNaN(timestamp)
        ? 'Recent'
        : dateObj.toLocaleDateString('en-IN', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });
      const dayKey = act.event_time.split('T')[0];

      // A: Funding Event (Prepaid Top-up / Deposit via UPI or Card)
      if (
        act.event_type === 'funding_event_successful' ||
        act.event_type?.includes('funding') ||
        (act.event_type?.includes('payment') && extra.amount > 0)
      ) {
        const rawAmount =
          typeof extra.amount === 'number'
            ? extra.amount
            : typeof extra.provider_amount === 'number'
            ? extra.provider_amount
            : parseFloat(extra.amount || extra.provider_amount || '0');
        const amount = parseFloat((rawAmount / 100).toFixed(2));
        const method = extra.network_id || 'UPI / NetBanking';

        parsedPayments.push({
          id: `dep_${timestamp}_${Math.random().toString(36).substring(7)}`,
          transactionId: extra.transaction_id || `DEP-${act.event_time.replace(/[-:TZ]/g, '').slice(0, 14)}`,
          trackingId: extra.transaction_id || `UPI-${timestamp}`,
          timestamp,
          date: formattedDate,
          amount,
          formattedAmount: `+${formatCurrency(amount, extra.currency || currency)}`,
          currency: extra.currency || currency,
          status: 'COMPLETED',
          paymentMethod: `Prepaid Deposit (${method})`,
          billingReason: 'Prepaid Wallet Funds Added',
          chargeType: 'FUNDS_ADDED',
          downloadUrl: `https://adsmanager.facebook.com/billing_hub/account?act=${cleanAccountId}`,
        });
      }
      // B: Ad Account Billing Charge (Spend deduction from wallet)
      else if (
        act.event_type === 'ad_account_billing_charge' ||
        act.event_type?.includes('billing_charge')
      ) {
        const rawAmount =
          typeof extra.new_value === 'number'
            ? extra.new_value
            : typeof extra.amount === 'number'
            ? extra.amount
            : parseFloat(extra.new_value || extra.amount || '0');
        const amount = parseFloat((rawAmount / 100).toFixed(2));
        seenBillingDayKeys.add(dayKey);

        parsedPayments.push({
          id: `chg_${extra.transaction_id || timestamp}`,
          transactionId: extra.transaction_id || `CHG-${timestamp}`,
          trackingId: extra.transaction_id || `TXN-${dayKey}`,
          timestamp,
          date: formattedDate,
          amount,
          formattedAmount: `-${formatCurrency(amount, extra.currency || currency)}`,
          currency: extra.currency || currency,
          status: 'COMPLETED',
          paymentMethod: 'Prepaid Wallet Balance',
          billingReason: 'Ad Spend Billing Deduction',
          chargeType: 'SPEND_DEDUCTION',
          downloadUrl: `https://adsmanager.facebook.com/billing_hub/account?act=${cleanAccountId}`,
        });
      }
    }

    // Process daily ad spend deductions from insights for days not in activities
    const rawInsights = Array.isArray(insightsRes?.data) ? insightsRes.data : [];
    for (const item of rawInsights) {
      const spend = parseFloat(item.spend || '0');
      if (spend <= 0) continue;

      const dayKey = item.date_start;
      if (seenBillingDayKeys.has(dayKey)) continue;

      const [year, month, day] = dayKey.split('-').map(Number);
      const dayDate = new Date(year, month - 1, day, 23, 59, 0);
      const timestamp = dayDate.getTime();
      const formattedDate = dayDate.toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });

      parsedPayments.push({
        id: `spend_${dayKey}`,
        transactionId: `SPEND-${dayKey.replace(/-/g, '')}`,
        trackingId: `META-${dayKey}`,
        timestamp,
        date: formattedDate,
        amount: spend,
        formattedAmount: `-${formatCurrency(spend, currency)}`,
        currency,
        status: 'COMPLETED',
        paymentMethod: 'Prepaid Wallet Balance',
        billingReason: `Daily Ad Spend Deduction (${(parseInt(item.clicks, 10) || 0).toLocaleString()} clicks)`,
        chargeType: 'SPEND_DEDUCTION',
        downloadUrl: `https://adsmanager.facebook.com/billing_hub/account?act=${cleanAccountId}`,
      });
    }

    // Sort newest transactions first
    parsedPayments.sort((a, b) => b.timestamp - a.timestamp);

    // Present Month calculations
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const presentMonthName = now.toLocaleString('en-IN', { month: 'long', year: 'numeric' });

    // Mark isCurrentMonth on each payment
    for (const p of parsedPayments) {
      const d = new Date(p.timestamp);
      p.isCurrentMonth = d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    }

    // Summary calculations
    const deposits = parsedPayments.filter((p) => p.chargeType === 'FUNDS_ADDED');
    const totalDeposits = deposits.reduce((sum, p) => sum + (p.amount || 0), 0);
    const lastDeposit = deposits[0] || null;

    const presentMonthDeposits = deposits.filter((p) => p.isCurrentMonth);
    const presentMonthFundsAdded = presentMonthDeposits.reduce((sum, p) => sum + (p.amount || 0), 0);
    const presentMonthDepositCount = presentMonthDeposits.length;

    // Calculate present month ad spend
    const presentMonthInsights = rawInsights.filter((item: any) => {
      if (!item.date_start) return false;
      const [y, m] = item.date_start.split('-').map(Number);
      return y === currentYear && m === currentMonth + 1;
    });
    const presentMonthSpendFromInsights = presentMonthInsights.reduce(
      (sum: number, item: any) => sum + parseFloat(item.spend || '0'),
      0
    );

    const deductions = parsedPayments.filter((p) => p.chargeType === 'SPEND_DEDUCTION');
    const presentMonthDeductions = deductions.filter((p) => p.isCurrentMonth);
    const presentMonthDeductionsTotal = presentMonthDeductions.reduce((sum, p) => sum + (p.amount || 0), 0);
    const presentMonthSpend = Math.max(presentMonthSpendFromInsights, presentMonthDeductionsTotal);

    const lifetimeAmountSpent = accountDetailsRes?.amount_spent
      ? parseMetaAmount(accountDetailsRes.amount_spent)
      : 0;

    const spendCap = accountDetailsRes?.spend_cap ? parseMetaAmount(accountDetailsRes.spend_cap) : null;

    return NextResponse.json({
      connected: true,
      accountId: state.selectedAccountId,
      accountName: accountDetailsRes?.name || state.accountName,
      currency,
      walletBalance,
      summary: {
        totalPaid: parseFloat(totalDeposits.toFixed(2)),
        presentMonthFundsAdded: parseFloat(presentMonthFundsAdded.toFixed(2)),
        presentMonthDepositCount,
        presentMonthSpend: parseFloat(presentMonthSpend.toFixed(2)),
        presentMonthName,
        totalTransactions: parsedPayments.length,
        successfulCount: parsedPayments.filter((p) => p.status === 'COMPLETED').length,
        lastPaymentDate: lastDeposit?.date || (parsedPayments[0]?.date ?? null),
        lastPaymentAmount: lastDeposit?.amount || (parsedPayments[0]?.amount ?? null),
        activePaymentMethod,
        isPrepayAccount: accountDetailsRes?.is_prepay_account ?? true,
        lifetimeAmountSpent,
        spendCap,
      },
      payments: parsedPayments,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to fetch Meta payment history' },
      { status: 500 }
    );
  }
}
