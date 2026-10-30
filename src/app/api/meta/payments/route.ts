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
          totalTransactions: 0,
          lastPaymentDate: null,
          lastPaymentAmount: null,
          activePaymentMethod: 'None',
        },
      });
    }

    const accountId = state.selectedAccountId;
    const formattedAccountId = accountId.startsWith('act_') ? accountId : `act_${accountId}`;
    const accessToken = state.accessToken;

    // 1. Fetch live ad account details (wallet, funding sources, spend)
    // 2. Fetch transactions from Meta Graph API
    const [accountDetailsRes, transactionsRes, activitiesRes] = await Promise.all([
      fetch(`https://graph.facebook.com/${META_GRAPH_API_VERSION}/${formattedAccountId}?fields=id,account_id,name,currency,balance,spend_cap,amount_spent,is_prepay_account,funding_source_details&access_token=${accessToken}`)
        .then(r => r.json())
        .catch(() => null),
      fetch(`https://graph.facebook.com/${META_GRAPH_API_VERSION}/${formattedAccountId}/transactions?fields=id,time,charge_type,status,billing_reason,amount,payment_option,product_type,tracking_id,download_uri&limit=100&access_token=${accessToken}`)
        .then(r => r.json())
        .catch(() => null),
      fetch(`https://graph.facebook.com/${META_GRAPH_API_VERSION}/${formattedAccountId}/activities?category=BILLING&fields=event_time,event_type,extra_data&limit=50&access_token=${accessToken}`)
        .then(r => r.json())
        .catch(() => null),
    ]);

    console.log('[META PAYMENTS TRANSACTIONS RAW]:', JSON.stringify(transactionsRes, null, 2));
    if (activitiesRes && activitiesRes.data?.length > 0) {
      console.log('[META PAYMENTS ACTIVITIES RAW]:', JSON.stringify(activitiesRes.data.slice(0, 5), null, 2));
    }

    const currency = accountDetailsRes?.currency || state.currency || 'INR';
    const walletBalance = extractWalletBalance(accountDetailsRes);
    const activePaymentMethod = accountDetailsRes?.funding_source_details?.display_string || 'Meta Prepaid / Card';

    // Parse transactions
    const rawTransactions = Array.isArray(transactionsRes?.data) ? transactionsRes.data : [];
    
    const parsedPayments = rawTransactions.map((tx: any) => {
      // Amount can be an object { amount: string, currency: string, formatted_amount?: string } or string/number
      let numericAmount = 0;
      if (tx.amount) {
        if (typeof tx.amount === 'object' && tx.amount.amount) {
          numericAmount = parseFloat(tx.amount.amount);
        } else if (typeof tx.amount === 'string' || typeof tx.amount === 'number') {
          // If in cents/paise (like balance/spend_cap) vs standard units
          const rawNum = typeof tx.amount === 'string' ? parseFloat(tx.amount) : tx.amount;
          numericAmount = rawNum > 10000 ? rawNum / 100 : rawNum;
        }
      }

      // Timestamp (Meta returns Unix seconds or ISO string)
      let timestamp = Date.now();
      if (tx.time) {
        timestamp = typeof tx.time === 'number' ? tx.time * 1000 : new Date(tx.time).getTime();
        // If time was already in milliseconds:
        if (tx.time > 1000000000000) {
          timestamp = tx.time;
        }
      }

      const txDate = new Date(timestamp);
      const formattedDate = isNaN(txDate.getTime()) 
        ? 'Recent' 
        : txDate.toLocaleDateString('en-IN', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });

      // Human-readable billing reason
      let readableReason = 'Payment for Ads';
      if (tx.billing_reason) {
        const r = String(tx.billing_reason).toUpperCase();
        if (r.includes('PREPAY') || r.includes('DEPOSIT')) readableReason = 'Prepaid Wallet Funds Added';
        else if (r.includes('THRESHOLD')) readableReason = 'Billing Threshold Payment';
        else if (r.includes('PERIODIC') || r.includes('MONTHLY')) readableReason = 'Monthly Billing Invoice';
        else if (r.includes('MANUAL')) readableReason = 'Manual Top-up / Payment';
        else readableReason = tx.billing_reason.replace(/_/g, ' ');
      } else if (accountDetailsRes?.is_prepay_account) {
        readableReason = 'Prepaid Wallet Top-up';
      }

      // Status
      let normalizedStatus: 'COMPLETED' | 'PENDING' | 'FAILED' = 'COMPLETED';
      if (tx.status) {
        const s = String(tx.status).toUpperCase();
        if (s.includes('FAIL') || s.includes('DECLINED') || s.includes('ERROR')) normalizedStatus = 'FAILED';
        else if (s.includes('PEND') || s.includes('PROCESS')) normalizedStatus = 'PENDING';
      }

      return {
        id: tx.id || `tx_${timestamp}`,
        transactionId: tx.id,
        trackingId: tx.tracking_id || tx.id,
        timestamp,
        date: formattedDate,
        amount: numericAmount,
        formattedAmount: formatCurrency(numericAmount, tx.amount?.currency || currency),
        currency: tx.amount?.currency || currency,
        status: normalizedStatus,
        paymentMethod: tx.payment_option || activePaymentMethod,
        billingReason: readableReason,
        chargeType: tx.charge_type || 'PAYMENT',
        downloadUrl: tx.download_uri || null,
      };
    });

    // If transactions edge was empty but activities has billing events, synthesize payments
    if (parsedPayments.length === 0 && Array.isArray(activitiesRes?.data)) {
      activitiesRes.data.forEach((act: any) => {
        if (act.event_type?.includes('BILLING') || act.event_type?.includes('PAYMENT')) {
          const timestamp = act.event_time ? act.event_time * 1000 : Date.now();
          const txDate = new Date(timestamp);
          const amount = act.extra_data?.amount ? parseFloat(act.extra_data.amount) / 100 : 0;
          
          parsedPayments.push({
            id: `act_${act.event_time}_${Math.random().toString(36).substring(7)}`,
            transactionId: act.extra_data?.transaction_id || `TXN-${act.event_time}`,
            trackingId: act.extra_data?.transaction_id || `REF-${act.event_time}`,
            timestamp,
            date: txDate.toLocaleDateString('en-IN', {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }),
            amount,
            formattedAmount: formatCurrency(amount, currency),
            currency,
            status: 'COMPLETED',
            paymentMethod: activePaymentMethod,
            billingReason: 'Ad Account Payment',
            chargeType: 'PAYMENT',
            downloadUrl: null,
          });
        }
      });
    }

    // Sort newest first
    parsedPayments.sort((a: any, b: any) => b.timestamp - a.timestamp);

    // Compute summary statistics
    const completedPayments = parsedPayments.filter((p: any) => p.status === 'COMPLETED');
    const totalPaid = completedPayments.reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
    const lastPayment = completedPayments[0] || null;

    return NextResponse.json({
      connected: true,
      accountId: state.selectedAccountId,
      accountName: accountDetailsRes?.name || state.accountName,
      currency,
      walletBalance,
      summary: {
        totalPaid: parseFloat(totalPaid.toFixed(2)),
        totalTransactions: parsedPayments.length,
        successfulCount: completedPayments.length,
        lastPaymentDate: lastPayment?.date || null,
        lastPaymentAmount: lastPayment?.amount || null,
        activePaymentMethod,
        isPrepayAccount: accountDetailsRes?.is_prepay_account ?? true,
        lifetimeAmountSpent: accountDetailsRes?.amount_spent ? parseMetaAmount(accountDetailsRes.amount_spent) : 0,
        spendCap: accountDetailsRes?.spend_cap ? parseMetaAmount(accountDetailsRes.spend_cap) : null,
      },
      payments: parsedPayments,
      rawMetaError: transactionsRes?.error || null,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to fetch Meta payment history' },
      { status: 500 }
    );
  }
}
