// ═══════════════════════════════════════════════════════════
//  The Curator — API Client
//  Drop-in replacement for localStorage calls.
//  Include <script src="api.js"></script> on any page.
// ═══════════════════════════════════════════════════════════

const API = (() => {
  const BASE = (window.location.port ? `http://localhost:${window.location.port}` : window.location.origin) + '/api';

  async function request(method, path, body) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(BASE + path, opts);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  // ─── Session helper ───
  function getSession() {
    try { return JSON.parse(localStorage.getItem('curator_auth')); } catch { return null; }
  }

  function getUserId() {
    const s = getSession();
    return s ? s.id : null;
  }

  // ─── Auth ───
  async function signup({ name, email, password, role, phone, company, license }) {
    const data = await request('POST', '/auth/signup', { name, email, password, role, phone, company, license });
    // Store session locally for quick access
    localStorage.setItem('curator_auth', JSON.stringify({
      id: data.user.id, email: data.user.email,
      name: data.user.name, role: data.user.role
    }));
    localStorage.setItem('curator_role', data.user.role);
    return data.user;
  }

  async function login({ email, password }) {
    const data = await request('POST', '/auth/login', { email, password });
    localStorage.setItem('curator_auth', JSON.stringify({
      id: data.user.id, email: data.user.email,
      name: data.user.name, role: data.user.role
    }));
    localStorage.setItem('curator_role', data.user.role);
    return data.user;
  }

  function logout() {
    const keys = Object.keys(localStorage).filter(k => k.startsWith('curator_'));
    keys.forEach(k => { if (k !== 'curator_accounts') localStorage.removeItem(k); });
  }

  // ─── Users ───
  async function getUser(id) {
    return (await request('GET', `/users/${id || getUserId()}`)).user;
  }

  async function updateUser(fields) {
    return (await request('PATCH', `/users/${getUserId()}`, fields)).user;
  }

  async function getAgents(search) {
    const q = search ? `?search=${encodeURIComponent(search)}` : '';
    return (await request('GET', `/agents${q}`)).agents;
  }

  // ─── Listings ───
  async function getListings(filters = {}) {
    const params = new URLSearchParams(filters).toString();
    return (await request('GET', `/listings${params ? '?' + params : ''}`)).listings;
  }

  async function getListing(id) {
    return (await request('GET', `/listings/${id}`)).listing;
  }

  async function createListing(listing) {
    return (await request('POST', '/listings', { ...listing, user_id: getUserId() })).listing;
  }

  async function updateListing(id, fields) {
    return (await request('PATCH', `/listings/${id}`, fields)).listing;
  }

  async function deleteListing(id) {
    return request('DELETE', `/listings/${id}`);
  }

  // ─── Follows ───
  async function follow(agentId) {
    return request('POST', '/follows', { follower_id: getUserId(), following_id: agentId });
  }

  async function unfollow(agentId) {
    return request('DELETE', '/follows', { follower_id: getUserId(), following_id: agentId });
  }

  async function getFollowing() {
    return (await request('GET', `/follows/${getUserId()}/following`)).following;
  }

  async function getFollowers(agentId) {
    return (await request('GET', `/follows/${agentId || getUserId()}/followers`));
  }

  // ─── Saves & Likes ───
  async function saveListing(listingId) {
    return request('POST', '/saves', { user_id: getUserId(), listing_id: listingId });
  }

  async function unsaveListing(listingId) {
    return request('DELETE', '/saves', { user_id: getUserId(), listing_id: listingId });
  }

  async function getSavedListings() {
    return (await request('GET', `/saves/${getUserId()}`)).saved;
  }

  async function likeListing(listingId) {
    return request('POST', '/likes', { user_id: getUserId(), listing_id: listingId });
  }

  async function unlikeListing(listingId) {
    return request('DELETE', '/likes', { user_id: getUserId(), listing_id: listingId });
  }

  async function getInteractions(listingId) {
    return request('GET', `/interactions/${getUserId()}/${listingId}`);
  }

  // ─── Conversations & Messages ───
  async function getConversations() {
    return (await request('GET', `/conversations/${getUserId()}`)).conversations;
  }

  async function getMessages(agentId) {
    return request('GET', `/conversations/${getUserId()}/${agentId}/messages`);
  }

  async function sendMessage({ agentId, text, type, metadata, listingId }) {
    return request('POST', '/messages', {
      user_id: getUserId(), agent_id: agentId,
      text, type, metadata, listing_id: listingId
    });
  }

  // ─── Notifications ───
  async function getNotifications() {
    return request('GET', `/notifications/${getUserId()}`);
  }

  async function markAllRead() {
    return request('PATCH', `/notifications/${getUserId()}/read-all`);
  }

  // ─── Applications ───
  async function applyToListing({ listingId, moveIn, message }) {
    return (await request('POST', '/applications', {
      user_id: getUserId(), listing_id: listingId,
      move_in: moveIn, message
    })).application;
  }

  async function getApplications() {
    return (await request('GET', `/applications/${getUserId()}`)).applications;
  }

  // ─── Tours ───
  async function scheduleTour({ listingId, agentId, date, time, notes }) {
    return (await request('POST', '/tours', {
      user_id: getUserId(), listing_id: listingId,
      agent_id: agentId, date, time, notes
    })).tour;
  }

  async function getTours() {
    return (await request('GET', `/tours/${getUserId()}`)).tours;
  }

  // ─── Comments ───
  async function getComments(listingId) {
    return (await request('GET', `/comments/${listingId}`)).comments;
  }

  async function addComment({ listingId, text, parentId }) {
    return (await request('POST', '/comments', {
      user_id: getUserId(), listing_id: listingId,
      parent_id: parentId, text
    })).comment;
  }

  // ─── Stats ───
  async function getStats(userId) {
    return request('GET', `/stats/${userId || getUserId()}`);
  }

  // ─── Uploads ───
  async function uploadFile(file) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(BASE + '/upload', { method: 'POST', body: form });
    if (!res.ok) throw new Error('Upload failed');
    return res.json();
  }

  async function uploadMultiple(files) {
    const form = new FormData();
    files.forEach(f => form.append('files', f));
    const res = await fetch(BASE + '/upload/multiple', { method: 'POST', body: form });
    if (!res.ok) throw new Error('Upload failed');
    return res.json();
  }

  async function uploadVideo(file) {
    const form = new FormData();
    form.append('video', file);
    const res = await fetch(BASE + '/upload/video', { method: 'POST', body: form });
    if (!res.ok) throw new Error('Upload failed');
    return res.json();
  }

  // ─── Group Chats ───
  async function createGroup({ name, memberIds, iconColor }) {
    return (await request('POST', '/groups', {
      name, created_by: getUserId(), member_ids: memberIds, icon_color: iconColor
    })).group;
  }

  async function getGroups() {
    return (await request('GET', `/groups/${getUserId()}`)).groups;
  }

  async function getGroupDetails(groupId) {
    return request('GET', `/groups/${groupId}/details`);
  }

  async function getGroupMessages(groupId) {
    return (await request('GET', `/groups/${groupId}/messages`)).messages;
  }

  async function sendGroupMessage({ groupId, text, type, metadata }) {
    return (await request('POST', `/groups/${groupId}/messages`, {
      sender_id: getUserId(), text, type, metadata
    })).message;
  }

  async function addGroupMember(groupId, userId) {
    return request('POST', `/groups/${groupId}/members`, { user_id: userId });
  }

  async function leaveGroup(groupId) {
    return request('DELETE', `/groups/${groupId}/members/${getUserId()}`);
  }

  // ─── Renter Profile ───
  async function saveRenterProfile(data) {
    return (await request('POST', '/renter-profile', { ...data, user_id: getUserId() })).profile;
  }

  async function getRenterProfile(userId) {
    return (await request('GET', `/renter-profile/${userId || getUserId()}`)).profile;
  }

  // ─── Rental History ───
  async function saveRentalHistory(entries) {
    return (await request('POST', '/rental-history', { user_id: getUserId(), entries })).history;
  }

  async function getRentalHistory(userId) {
    return (await request('GET', `/rental-history/${userId || getUserId()}`)).history;
  }

  // ─── Application Details (Extended) ───
  async function saveApplicationDetails(data) {
    return (await request('POST', '/application-details', data)).detail;
  }

  async function getApplicationDetails(applicationId) {
    return (await request('GET', `/application-details/${applicationId}`)).detail;
  }

  // ─── Agent Dashboard ───
  async function getAgentApplications() {
    return (await request('GET', `/agent/applications/${getUserId()}`)).applications;
  }

  async function getAgentApplicationFull(appId) {
    return request('GET', `/agent/application/${appId}/full`);
  }

  async function updateApplicationStatus(appId, status) {
    return (await request('PATCH', `/applications/${appId}`, { status })).application;
  }

  // ─── Public API ───
  return {
    getSession, getUserId,
    signup, login, logout,
    getUser, updateUser, getAgents,
    getListings, getListing, createListing, updateListing, deleteListing,
    follow, unfollow, getFollowing, getFollowers,
    saveListing, unsaveListing, getSavedListings,
    likeListing, unlikeListing, getInteractions,
    getConversations, getMessages, sendMessage,
    getNotifications, markAllRead,
    applyToListing, getApplications,
    scheduleTour, getTours,
    getComments, addComment,
    getStats,
    uploadFile, uploadMultiple, uploadVideo,
    createGroup, getGroups, getGroupDetails, getGroupMessages, sendGroupMessage, addGroupMember, leaveGroup,
    saveRenterProfile, getRenterProfile,
    saveRentalHistory, getRentalHistory,
    saveApplicationDetails, getApplicationDetails,
    getAgentApplications, getAgentApplicationFull, updateApplicationStatus,

    // Saved searches
    getSavedSearches, createSavedSearch, updateSavedSearch, deleteSavedSearch, runSavedSearch,
    // Collections
    getCollections, createCollection, deleteCollection, getCollectionItems, addCollectionItem, removeCollectionItem,
    // Shared wishlists
    createWishlist, getUserWishlists, getWishlistFull, getWishlistByToken, joinWishlist, leaveWishlist,
    addWishlistItem, removeWishlistItem, voteWishlistItem,
    // Alerts
    getAlerts, markAlertsRead, dismissAlert,
    // Price history + availability
    getPriceHistory, setAvailability,
  };

  // ─── Saved searches ───
  async function getSavedSearches() {
    return (await request('GET', `/saved-searches/${getUserId()}`)).searches;
  }
  async function createSavedSearch({ name, criteria, alertsEmail = true, alertsPush = true }) {
    return (await request('POST', '/saved-searches', { user_id: getUserId(), name, criteria, alerts_email: alertsEmail, alerts_push: alertsPush })).search;
  }
  async function updateSavedSearch(id, fields) {
    return (await request('PATCH', `/saved-searches/${id}`, fields)).search;
  }
  async function deleteSavedSearch(id) {
    return request('DELETE', `/saved-searches/${id}`);
  }
  async function runSavedSearch(id) {
    return request('POST', `/saved-searches/${id}/run`);
  }

  // ─── Collections ───
  async function getCollections() {
    return (await request('GET', `/collections/${getUserId()}`)).collections;
  }
  async function createCollection({ name, iconColor }) {
    return (await request('POST', '/collections', { user_id: getUserId(), name, icon_color: iconColor })).collection;
  }
  async function deleteCollection(id) {
    return request('DELETE', `/collections/${id}`);
  }
  async function getCollectionItems(collectionId) {
    return (await request('GET', `/collections/${collectionId}/items`)).items;
  }
  async function addCollectionItem(collectionId, { listingId, note }) {
    return request('POST', `/collections/${collectionId}/items`, { listing_id: listingId, added_by: getUserId(), note });
  }
  async function removeCollectionItem(collectionId, listingId) {
    return request('DELETE', `/collections/${collectionId}/items/${listingId}`);
  }

  // ─── Shared wishlists ───
  async function createWishlist({ name, description }) {
    return (await request('POST', '/wishlists', { owner_id: getUserId(), name, description })).wishlist;
  }
  async function getUserWishlists() {
    return (await request('GET', `/wishlists/user/${getUserId()}`)).wishlists;
  }
  async function getWishlistFull(id) {
    return request('GET', `/wishlists/${id}/full`);
  }
  async function getWishlistByToken(token) {
    return (await request('GET', `/wishlists/token/${token}`)).wishlist;
  }
  async function joinWishlist(id) {
    return request('POST', `/wishlists/${id}/join`, { user_id: getUserId() });
  }
  async function leaveWishlist(id) {
    return request('DELETE', `/wishlists/${id}/members/${getUserId()}`);
  }
  async function addWishlistItem(id, { listingId, note }) {
    return request('POST', `/wishlists/${id}/items`, { listing_id: listingId, added_by: getUserId(), note });
  }
  async function removeWishlistItem(id, listingId) {
    return request('DELETE', `/wishlists/${id}/items/${listingId}`);
  }
  async function voteWishlistItem(itemId, reaction) {
    return request('POST', `/wishlists/items/${itemId}/vote`, { user_id: getUserId(), reaction });
  }

  // ─── Alerts ───
  async function getAlerts() {
    return (await request('GET', `/alerts/${getUserId()}`)).alerts;
  }
  async function markAlertsRead() {
    return request('PATCH', `/alerts/${getUserId()}/read-all`);
  }
  async function dismissAlert(id) {
    return request('DELETE', `/alerts/${id}`);
  }

  // ─── Price history + availability ───
  async function getPriceHistory(listingId) {
    return (await request('GET', `/listings/${listingId}/price-history`)).history;
  }
  async function setAvailability(listingId, availability) {
    return request('POST', `/listings/${listingId}/availability`, { availability });
  }
})();
