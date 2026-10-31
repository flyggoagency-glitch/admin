import { NextResponse } from 'next/server';
import { 
  getSharedPortals, 
  getOrCreateSharedPortal, 
  toggleSharedPortal, 
  regenerateSharedPortal, 
  revokeSharedPortal 
} from '@/lib/meta-store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const portals = await getSharedPortals();
    const host = request.headers.get('host') || 'localhost:3000';
    const protocol = request.headers.get('x-forwarded-proto') || (host.includes('localhost') ? 'http' : 'https');
    const baseUrl = `${protocol}://${host}`;

    const portalsList = Object.values(portals).map(portal => ({
      ...portal,
      shareUrl: `${baseUrl}/portal/share/${portal.token}`,
    }));

    return NextResponse.json({
      success: true,
      portals: portalsList,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to fetch shared portals' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action = 'get_or_create', accountId, accountName, currency = 'INR', token, isActive } = body;

    const host = request.headers.get('host') || 'localhost:3000';
    const protocol = request.headers.get('x-forwarded-proto') || (host.includes('localhost') ? 'http' : 'https');
    const baseUrl = `${protocol}://${host}`;

    if (action === 'get_or_create') {
      if (!accountId) {
        return NextResponse.json({ error: 'accountId is required' }, { status: 400 });
      }
      const portal = await getOrCreateSharedPortal(accountId, accountName, currency);
      return NextResponse.json({
        success: true,
        portal,
        shareUrl: `${baseUrl}/portal/share/${portal.token}`,
      });
    }

    if (action === 'toggle') {
      if (!token) {
        return NextResponse.json({ error: 'token is required' }, { status: 400 });
      }
      const portal = await toggleSharedPortal(token, isActive ?? true);
      if (!portal) {
        return NextResponse.json({ error: 'Portal not found' }, { status: 404 });
      }
      return NextResponse.json({
        success: true,
        portal,
        shareUrl: `${baseUrl}/portal/share/${portal.token}`,
      });
    }

    if (action === 'regenerate') {
      if (!accountId) {
        return NextResponse.json({ error: 'accountId is required' }, { status: 400 });
      }
      const portal = await regenerateSharedPortal(accountId, accountName, currency);
      return NextResponse.json({
        success: true,
        portal,
        shareUrl: `${baseUrl}/portal/share/${portal.token}`,
      });
    }

    if (action === 'revoke') {
      if (!token) {
        return NextResponse.json({ error: 'token is required' }, { status: 400 });
      }
      const success = await revokeSharedPortal(token);
      return NextResponse.json({ success });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to process share portal action' },
      { status: 500 }
    );
  }
}
