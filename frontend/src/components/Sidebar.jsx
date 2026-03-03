export default function Sidebar({
  conversations,
  activeConvId,
  isOpen,
  onNewChat,
  onSelectConversation,
  onClose,
}) {
  return (
    <>
      <div
        className={`sidebar-overlay ${isOpen ? 'open' : ''}`}
        onClick={onClose}
      />
      <div className={`sidebar ${isOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <button className="new-chat-btn" onClick={onNewChat}>
            + New Chat
          </button>
        </div>
        <div className="conversation-list">
          {conversations.map((conv) => (
            <div
              key={conv.id}
              className={`conversation-item ${conv.id === activeConvId ? 'active' : ''}`}
              onClick={() => onSelectConversation(conv.id)}
            >
              {conv.title}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
