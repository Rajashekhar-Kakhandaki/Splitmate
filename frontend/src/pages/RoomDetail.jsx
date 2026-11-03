import { useCallback, useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import api, { receiptImageUrl } from "../lib/api";
import { formatRupees } from "../lib/format";
import { useAuth } from "../context/AuthContext.jsx";
import toast from "react-hot-toast";
import AppHeader from "../components/AppHeader.jsx";
import Avatar from "../components/Avatar.jsx";
import AddExpenseForm from "../components/AddExpenseForm.jsx";
import SettleUp from "../components/SettleUp.jsx";
import AnalyticsCharts from "../components/AnalyticsCharts.jsx";
import DownloadReportButton from "../components/DownloadReportButton.jsx";
import BudgetAlert from "../components/BudgetAlert.jsx";
import RecurringExpenses from "../components/RecurringExpenses.jsx";
import ReceiptModal from "../components/ReceiptModal.jsx";
import MessagesSection from "../components/MessagesSection.jsx";

export default function RoomDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [room, setRoom] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [viewingReceipt, setViewingReceipt] = useState(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const [confirmRemoveMember, setConfirmRemoveMember] = useState(null);
  const [removingMember, setRemovingMember] = useState(false);

  const loadAll = useCallback(async () => {
    const [roomRes, dashboardRes] = await Promise.all([
      api.get(`/rooms/${id}`),
      api.get(`/rooms/${id}/dashboard`),
    ]);
    setRoom(roomRes.data.room);
    setDashboard(dashboardRes.data);
    setRefreshKey(prev => prev + 1);
  }, [id]);

  useEffect(() => {
    loadAll().catch((err) =>
      setError(err.response?.data?.error || "Couldn't load this room.")
    );
  }, [loadAll]);

  function copyCode() {
    if (!room) return;
    navigator.clipboard.writeText(room.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function handleDeleteRoom() {
    setDeleting(true);
    try {
      const res = await api.delete(`/rooms/${id}`);
      toast.success(res.data.message || "Workspace deleted successfully");
      navigate("/");
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to delete workspace.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleLeaveRoom() {
    setLeaving(true);
    try {
      const res = await api.post(`/rooms/${id}/leave`);
      toast.success(res.data.message || "Left workspace successfully");
      navigate("/");
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to leave workspace.");
    } finally {
      setLeaving(false);
    }
  }

  async function handleRemoveMember(memberId) {
    setRemovingMember(true);
    try {
      await api.delete(`/rooms/${id}/members/${memberId}`);
      toast.success("Member removed from workspace");
      setConfirmRemoveMember(null);
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to remove member");
    } finally {
      setRemovingMember(false);
    }
  }

  if (error) {
    return (
      <div className="min-h-screen bg-paper dark:bg-dark-bg">
        <AppHeader crumb="Room" />
        <main className="px-6 sm:px-12 py-12 max-w-2xl mx-auto">
          <p className="text-sm text-owe bg-owe/10 border border-owe/30 rounded-lg px-3 py-2">
            {error}
          </p>
        </main>
      </div>
    );
  }

  if (!room || !dashboard) {
    return (
      <div className="min-h-screen bg-paper dark:bg-dark-bg">
        <AppHeader crumb="Room" />
        <main className="px-6 sm:px-12 py-12 max-w-7xl mx-auto flex items-center justify-center min-h-[50vh]">
          <div className="flex flex-col items-center gap-4 animate-pulse">
            <div className="w-12 h-12 rounded-full border-4 border-ink/10 dark:border-white/10 border-t-cover animate-spin"></div>
            <p className="font-mono text-xs uppercase tracking-widest text-ink/40 dark:text-dark-ink-muted">Loading Workspace...</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fcfbf9] dark:bg-[#121212] selection:bg-cover/20 transition-colors">
      <AppHeader crumb={room.roomName} />

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in {
          animation: fadeIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}</style>

      {/* Leave Room Confirmation Modal */}
      {confirmLeave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in">
          <div className="bg-paper dark:bg-[#1a1a1a] border border-ink/10 dark:border-white/10 rounded-2xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="font-display text-2xl text-ink dark:text-white">
              Leave Workspace?
            </h3>
            <p className="text-xs text-ink/70 dark:text-white/70 leading-relaxed">
              Are you sure you want to leave "{room.roomName}"? You will no longer see this workspace in your account.
            </p>
            <div className="flex items-center justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                disabled={leaving}
                className="px-4 py-2.5 rounded-xl border border-ink/10 dark:border-white/10 text-xs font-mono uppercase text-ink/70 dark:text-white/70 hover:bg-ink/5 dark:hover:bg-white/5 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLeaveRoom}
                disabled={leaving}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-mono uppercase font-bold shadow-md transition-all disabled:opacity-50 cursor-pointer"
              >
                {leaving ? "Leaving..." : "Leave Workspace"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Room Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in">
          <div className="bg-paper dark:bg-[#1a1a1a] border border-ink/10 dark:border-white/10 rounded-2xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="font-display text-2xl text-owe">
              Delete Workspace Permanently?
            </h3>
            <p className="text-xs text-ink/70 dark:text-white/70 leading-relaxed">
              Are you sure you want to permanently delete "{room.roomName}"? All expenses, budgets, and recurring items will be permanently erased for all members.
            </p>
            <div className="flex items-center justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
                className="px-4 py-2.5 rounded-xl border border-ink/10 dark:border-white/10 text-xs font-mono uppercase text-ink/70 dark:text-white/70 hover:bg-ink/5 dark:hover:bg-white/5 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteRoom}
                disabled={deleting}
                className="px-5 py-2.5 rounded-xl bg-owe text-white text-xs font-mono uppercase font-bold shadow-md hover:bg-owe/90 transition-all disabled:opacity-50 cursor-pointer"
              >
                {deleting ? "Deleting..." : "Delete Workspace"}
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto px-6 sm:px-10 lg:px-16 py-12 lg:py-16 max-w-[1400px] w-full animate-fade-in">
        
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-14">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <span className="font-mono text-[10px] tracking-[0.2em] uppercase bg-ink/5 dark:bg-white/10 text-ink/60 dark:text-white/60 px-2.5 py-1 rounded-md backdrop-blur-sm border border-ink/5 dark:border-white/5">
                Workspace
              </span>
              <span className="text-xs font-medium text-ink/40 dark:text-white/40 flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-cover"></div>
                {room.members.length} {room.members.length === 1 ? "member" : "members"} active
              </span>
            </div>
            <h1 className="font-display text-5xl lg:text-6xl text-ink dark:text-white tracking-tight">{room.roomName}</h1>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={copyCode}
              className="flex items-center gap-3 rounded-full bg-white/60 dark:bg-white/5 border border-ink/10 dark:border-white/10 px-5 py-2.5 hover:bg-white dark:hover:bg-white/10 transition-all shadow-sm backdrop-blur-sm"
              title="Copy room code"
            >
              <span className="font-mono text-[10px] uppercase tracking-widest text-ink/50 dark:text-white/50">
                Code
              </span>
              <span className="font-mono text-base font-bold tracking-[0.15em] text-ink dark:text-white">
                {room.roomCode}
              </span>
              <span className="font-mono text-[10px] text-cover dark:text-gold">
                {copied ? "Copied!" : ""}
              </span>
            </button>
            <DownloadReportButton roomId={id} roomName={room.roomName} />
            <Link
              to={`/rooms/${id}/history`}
              className="flex items-center gap-2 rounded-full bg-white/60 dark:bg-white/5 border border-ink/10 dark:border-white/10 px-5 py-2.5 hover:bg-white dark:hover:bg-white/10 transition-all shadow-sm backdrop-blur-sm font-mono text-[10px] uppercase tracking-widest text-ink/70 dark:text-white/70"
            >
              History →
            </Link>

            {/* Leave Room Button */}
            <button
              onClick={() => setConfirmLeave(true)}
              className="flex items-center gap-2 rounded-full bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 px-5 py-2.5 transition-all shadow-sm backdrop-blur-sm font-mono text-[10px] uppercase tracking-widest font-bold cursor-pointer"
              title="Remove yourself from this workspace"
            >
              <span>🚪</span>
              <span>Leave Room</span>
            </button>

            {/* Delete Room Button (Owner only) */}
            {room.createdBy === user?.id && (
              <button
                onClick={() => setConfirmDelete(true)}
                className="flex items-center gap-2 rounded-full bg-owe/10 hover:bg-owe/20 text-owe border border-owe/30 px-5 py-2.5 transition-all shadow-sm backdrop-blur-sm font-mono text-[10px] uppercase tracking-widest font-bold cursor-pointer"
                title="Permanently delete workspace for all members"
              >
                <span>🗑️</span>
                <span>Delete Room</span>
              </button>
            )}
          </div>
        </div>

        {/* 4-Column Stat Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 mb-12">
          <StatCard label="Total this month" value={formatRupees(dashboard.totalThisMonth)} />
          <StatCard label="Your spend this month" value={formatRupees(dashboard.myContributionThisMonth)} />
          <StatCard label="To Pay" value={formatRupees(dashboard.youOwe)} tone="owe" />
          <StatCard label="To Receive" value={formatRupees(dashboard.youAreOwed)} tone="owed" />
        </div>

        {/* 2-Column Main Layout */}
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          
          {/* Left Column (Spans 8) - Main Activity */}
          <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-10">
            
            {/* Add Expense Section */}
            <div className="bg-white/40 dark:bg-white/5 backdrop-blur-xl border border-ink/10 dark:border-white/10 rounded-[2rem] p-2 shadow-sm">
              {showAddExpense ? (
                <div className="p-4 sm:p-6 bg-white dark:bg-[#1a1a1a] rounded-[1.5rem] shadow-lg">
                  <AddExpenseForm
                    room={room}
                    currentUserId={user.id}
                    onClose={() => setShowAddExpense(false)}
                    onCreated={() => {
                      setShowAddExpense(false);
                      loadAll();
                    }}
                  />
                </div>
              ) : (
                <button
                  onClick={() => setShowAddExpense(true)}
                  className="w-full group flex items-center justify-center gap-4 py-8 rounded-[1.5rem] border-2 border-dashed border-ink/15 dark:border-white/15 hover:border-cover dark:hover:border-cover hover:bg-cover/5 dark:hover:bg-cover/10 transition-all"
                >
                  <div className="w-12 h-12 flex items-center justify-center rounded-full bg-cover text-white shadow-lg group-hover:scale-110 transition-transform">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-6 h-6">
                      <path d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h4.5v4.5a.75.75 0 001.5 0v-4.5h4.5a.75.75 0 000-1.5h-4.5v-4.5z" />
                    </svg>
                  </div>
                  <span className="font-display text-2xl text-ink dark:text-white">Log an Expense</span>
                </button>
              )}
            </div>

            {/* Recent expenses */}
            <div className="bg-white/40 dark:bg-white/5 backdrop-blur-xl border border-ink/10 dark:border-white/10 rounded-[2rem] p-6 sm:p-8 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <p className="font-mono text-[10px] uppercase tracking-widest text-ink/50 dark:text-dark-ink-muted">
                  Recent Activity
                </p>
                <Link to={`/rooms/${id}/history`} className="text-xs font-medium text-cover hover:underline">View all</Link>
              </div>
              
              {dashboard.recentExpenses.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-ink/10 dark:border-white/10 rounded-2xl">
                  <p className="text-ink/40 dark:text-white/40">No expenses logged yet. Add one above.</p>
                </div>
              ) : (
                <div className="divide-y divide-ink/5 dark:divide-white/5">
                  {dashboard.recentExpenses.slice(0, 5).map((exp) => {
                    const myShare = exp.shares?.find((s) => s.memberId === user?.id);
                    let displayAmount = exp.amount;
                    let isSplitAmount = false;

                    if (myShare) {
                      displayAmount = myShare.shareAmount;
                      if (myShare.shareAmount !== exp.amount) {
                        isSplitAmount = true;
                      }
                    }

                    return (
                      <div key={exp.id} className="group flex items-center justify-between py-4 gap-4 hover:bg-ink/5 dark:hover:bg-white/5 -mx-4 px-4 rounded-xl transition-colors">
                        <div className="flex items-center gap-4 min-w-0">
                          {exp.receiptUrl ? (
                            <button
                              type="button"
                              onClick={() => setViewingReceipt({ url: exp.receiptUrl, title: exp.title })}
                              className="shrink-0 relative overflow-hidden rounded-xl border border-ink/10 dark:border-white/10 shadow-sm cursor-pointer group/btn"
                              title="Click to view bill image"
                            >
                              <img
                                src={receiptImageUrl(exp.receiptUrl)}
                                alt="Receipt"
                                onError={(e) => {
                                  e.target.onerror = null;
                                  e.target.style.display = "none";
                                }}
                                className="w-12 h-12 object-cover group-hover/btn:scale-110 transition-transform duration-300"
                              />
                              <div className="absolute inset-0 bg-black/20 flex items-center justify-center opacity-0 group-hover/btn:opacity-100 transition-opacity">
                                <span className="text-white text-xs">📷</span>
                              </div>
                            </button>
                          ) : (
                            <div className="shrink-0 w-12 h-12 rounded-xl bg-ink/5 dark:bg-white/5 flex items-center justify-center border border-ink/5 dark:border-white/5">
                              <span className="font-mono text-xs text-ink/40 dark:text-white/40">{exp.category ? exp.category.slice(0, 2).toUpperCase() : "EX"}</span>
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-base font-medium truncate text-ink dark:text-white">{exp.title}</p>
                              {exp.shares && exp.shares.length === 1 && (
                                <span className="shrink-0 text-[9px] font-mono uppercase tracking-wider bg-cover/10 text-cover dark:text-gold dark:bg-gold/10 px-2 py-0.5 rounded-full border border-cover/20 dark:border-gold/20">
                                  Personal
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-ink/50 dark:text-white/40 mt-0.5">
                              {exp.category} · paid by <span className="font-medium text-ink/70 dark:text-white/70">{exp.paidBy?.name || exp.paidBy || "Member"}</span>
                            </p>
                            {exp.receiptUrl && (
                              <button
                                type="button"
                                onClick={() => setViewingReceipt({ url: exp.receiptUrl, title: exp.title })}
                                className="inline-flex items-center gap-1 text-[9px] font-mono uppercase tracking-wider bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 px-2 py-0.5 rounded-full border border-sky-500/20 transition-all cursor-pointer mt-1"
                                title="Click to view full receipt photo"
                              >
                                <span>📷 View Receipt</span>
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-lg font-medium text-ink dark:text-white">{formatRupees(displayAmount)}</p>
                          {isSplitAmount && (
                            <span className="text-[9px] font-mono text-ink/40 dark:text-white/40 block">
                              Total: {formatRupees(exp.amount)}
                            </span>
                          )}
                          <p className="text-[10px] uppercase tracking-widest text-ink/40 dark:text-white/30 mt-1 flex flex-col items-end gap-0.5">
                            <span>{new Date(exp.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                            <span className="text-[9px] opacity-70">{new Date(exp.date).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Analytics */}
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-ink/50 dark:text-dark-ink-muted mb-4 pl-2">
                Spending Analytics
              </p>
              <AnalyticsCharts
                categoryBreakdown={dashboard.categoryBreakdown}
                myCategoryBreakdown={dashboard.myCategoryBreakdown}
                monthlyTrend={dashboard.monthlyTrend}
                myMonthlyTrend={dashboard.myMonthlyTrend}
                memberContribution={dashboard.memberContribution}
                dailyTrend={dashboard.dailyTrend}
                myDailyTrend={dashboard.myDailyTrend}
                individualDailyTrend={dashboard.individualDailyTrend}
                roomId={id}
              />
            </div>

          </div>

          {/* Right Column (Spans 4) - Management */}
          <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-8">
            
            {/* Budget Alert Component manages its own styling, but we wrap it for consistent layout */}
            <BudgetAlert
              roomId={id}
              totalThisMonth={dashboard.totalThisMonth}
              onBudgetChange={loadAll}
            />
            
            <SettleUp roomId={id} currentUserId={user.id} onSettled={loadAll} refreshTrigger={refreshKey} />
            
            <MessagesSection roomId={id} currentUserId={user.id} onRefresh={loadAll} refreshTrigger={refreshKey} />

            <RecurringExpenses
              room={room}
              currentUserId={user.id}
              onExpenseLogged={loadAll}
            />

            {/* Members Widget */}
            <div className="bg-white/40 dark:bg-white/5 border border-ink/10 dark:border-white/10 rounded-[2rem] p-6 backdrop-blur-md">
              <p className="font-mono text-[10px] uppercase tracking-widest text-ink/50 dark:text-white/50 mb-5">
                Workspace Members ({room.members.length})
              </p>
              <div className="space-y-4">
                {room.members.map((m) => {
                  const isMe = m.id === user?.id;
                  const isRoomCreator = room.createdBy === user?.id;
                  const canRemove = (isRoomCreator || isMe) && !isMe;

                  return (
                    <div key={m.id} className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={m.name} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink dark:text-white truncate">
                            {m.name} {isMe ? "(You)" : ""}
                          </p>
                          <p className="text-xs text-ink/40 dark:text-white/40 truncate">{m.email}</p>
                        </div>
                      </div>
                      {canRemove && (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveMember(m)}
                          className="p-2 text-owe/70 hover:text-owe hover:bg-owe/10 rounded-lg transition-colors cursor-pointer"
                          title={`Remove ${m.name} from workspace`}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                            <path fillRule="evenodd" d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C7.827 4.025 8.66 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z" clipRule="evenodd" />
                          </svg>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

        </div>
      </main>

      {/* Remove Member Confirmation Modal */}
      {confirmRemoveMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in">
          <div className="bg-paper dark:bg-[#1a1a1a] border border-ink/10 dark:border-white/10 rounded-2xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="font-display text-2xl text-ink dark:text-white">
              Remove {confirmRemoveMember.name}?
            </h3>
            <p className="text-xs text-ink/70 dark:text-white/70 leading-relaxed">
              Are you sure you want to remove "{confirmRemoveMember.name}" from this workspace? They will no longer have access to workspace expenses or settlements.
            </p>
            <div className="flex items-center justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={() => setConfirmRemoveMember(null)}
                disabled={removingMember}
                className="px-4 py-2.5 rounded-xl border border-ink/10 dark:border-white/10 text-xs font-mono uppercase text-ink/70 dark:text-white/70 hover:bg-ink/5 dark:hover:bg-white/5 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleRemoveMember(confirmRemoveMember.id)}
                disabled={removingMember}
                className="px-5 py-2.5 rounded-xl bg-owe text-white text-xs font-mono uppercase font-bold shadow-md hover:bg-owe/90 transition-all disabled:opacity-50 cursor-pointer"
              >
                {removingMember ? "Removing..." : "Remove Member"}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingReceipt && (
        <ReceiptModal
          imageUrl={viewingReceipt.url}
          title={viewingReceipt.title}
          onClose={() => setViewingReceipt(null)}
        />
      )}
    </div>
  );
}

function StatCard({ label, value, tone }) {
  const isOwe = tone === "owe";
  const isOwed = tone === "owed";
  
  let bgClass = "bg-white/60 dark:bg-white/5";
  let borderClass = "border-ink/10 dark:border-white/10";
  let textClass = "text-ink dark:text-white";
  let shadowClass = "shadow-sm";
  
  if (isOwe) {
    bgClass = "bg-gradient-to-br from-owe/10 to-owe/5 dark:from-owe/20 dark:to-owe/5";
    borderClass = "border-owe/20 dark:border-owe/20";
    textClass = "text-owe dark:text-red-400";
    shadowClass = "shadow-[0_4px_20px_-4px_rgba(239,68,68,0.15)]";
  } else if (isOwed) {
    bgClass = "bg-gradient-to-br from-owed/10 to-owed/5 dark:from-owed/20 dark:to-owed/5";
    borderClass = "border-owed/20 dark:border-owed/20";
    textClass = "text-owed dark:text-emerald-400";
    shadowClass = "shadow-[0_4px_20px_-4px_rgba(16,185,129,0.15)]";
  }

  return (
    <div className={`relative overflow-hidden rounded-[1.5rem] p-6 sm:p-8 border backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 ${bgClass} ${borderClass} ${shadowClass}`}>
      <p className="font-mono text-[10px] uppercase tracking-widest text-ink/50 dark:text-white/50 mb-3 relative z-10">
        {label}
      </p>
      <p className={`font-display text-3xl sm:text-4xl tracking-tight relative z-10 ${textClass}`}>
        {value}
      </p>
      
      {/* Decorative background glow for tone cards */}
      {(isOwe || isOwed) && (
        <div className={`absolute -bottom-12 -right-12 w-32 h-32 rounded-full blur-3xl opacity-50 ${isOwe ? 'bg-owe' : 'bg-owed'}`}></div>
      )}
    </div>
  );
}
