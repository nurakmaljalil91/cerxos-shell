/** How the signed-in user relates to another user, as UserService reports it. */
export type FriendRelationship = 'none' | 'friends' | 'request_sent' | 'request_received' | 'blocked';

/** The public part of a user's profile. */
export type PublicProfile = {
  userId: string;
  username: string;
  displayName?: string | null;
  imageUrl?: string | null;
  bio?: string | null;
  /** How the signed-in user relates to this user; `null` for the signed-in user's own profile. */
  relationship?: FriendRelationship | null;
}

/** A friendship or a pending friend request. */
export type Friendship = {
  id: string;
  /** The other user. */
  user: PublicProfile;
  status: 'pending' | 'accepted';
  /** Whether the signed-in user sent the request. */
  isOutgoing: boolean;
  requestedAt: string;
  acceptedAt?: string | null;
}

/** A user the signed-in user has blocked. */
export type BlockedUser = {
  user: PublicProfile;
  blockedAt: string;
}

/** The relationship between the signed-in user and another user. */
export type FriendshipStatus = {
  userId: string;
  relationship: FriendRelationship;
}

/** A page of results. */
export type Page<T> = {
  items?: T[] | null;
  pageNumber?: number;
  totalPages?: number;
  totalCount?: number;
}

/** The standard Cerxos API response wrapper. */
export type ApiResponse<T> = {
  success?: boolean;
  message?: string | null;
  data?: T | null;
  errors?: Record<string, string[]> | null;
}

/** An amount of one currency still to buy on a wishlist. */
export type MoneyTotal = {
  currency: string;
  amount: number;
}

/** A wishlist a friend shares with friends, as PlannerService returns it. */
export type SharedWishlist = {
  id: number;
  name: string;
  kind: string;
  ownerId: string;
  visibility: string;
  openCount: number;
  totalCount: number;
  unboughtTotals?: MoneyTotal[] | null;
}

/** The most entries loaded per Friends page section. */
export const FRIENDS_PAGE_SIZE = 100;

/** Picks the name to show for a user: their display name, or else their username. */
export function displayNameOf(profile: Pick<PublicProfile, 'displayName' | 'username'>): string {
  return profile.displayName?.trim() || profile.username;
}
