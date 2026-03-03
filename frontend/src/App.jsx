import { useState, useRef, useEffect, useCallback } from 'react';
import MessageBubble from './components/MessageBubble';
import Sidebar from './components/Sidebar';
import WelcomeScreen from './components/WelcomeScreen';
import './App.css';

export default function App() {
  // Conversations: { id, title, messages: [{role, content}], serverId }
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  const activeConv = conversations.find((c) => c.id === activeConvId);
  const messages = activeConv?.messages || [];

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const createNewChat = useCallback(() => {
    const id = crypto.randomUUID();
    setConversations((prev) => [{ id, title: 'New Chat', messages: [], serverId: null }, ...prev]);
    setActiveConvId(id);
    setSidebarOpen(false);
  }, []);

  const sendMessage = useCallback(
    async (text) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;

      let convId = activeConvId;
      let serverId = activeConv?.serverId || null;

      // Create conversation if none active
      if (!convId) {
        convId = crypto.randomUUID();
        setConversations((prev) => [
          { id: convId, title: trimmed.slice(0, 40), messages: [], serverId: null },
          ...prev,
        ]);
        setActiveConvId(convId);
      }

      // Add user message + empty bot message for streaming
      const userMsg = { role: 'user', content: trimmed };
      const botMsg = { role: 'assistant', content: '' };
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const updated = { ...c, messages: [...c.messages, userMsg, botMsg] };
          if (c.messages.length === 0) updated.title = trimmed.slice(0, 40);
          return updated;
        })
      );

      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      setIsStreaming(true);

      try {
        const response = await fetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: trimmed, conversation_id: serverId }),
        });

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            try {
              const data = JSON.parse(line.slice(6));

              if (data.conversation_id) {
                serverId = data.conversation_id;
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id === convId ? { ...c, serverId: data.conversation_id } : c
                  )
                );
              }

              if (data.token) {
                accumulated += data.token;
                const currentText = accumulated;
                setConversations((prev) =>
                  prev.map((c) => {
                    if (c.id !== convId) return c;
                    const msgs = [...c.messages];
                    const lastMsg = msgs[msgs.length - 1];
                    if (lastMsg && lastMsg.role === 'assistant') {
                      msgs[msgs.length - 1] = { ...lastMsg, content: currentText };
                    }
                    return { ...c, messages: msgs };
                  })
                );
              }
            } catch {
              // ignore parse errors for incomplete chunks
            }
          }
        }
      } catch (err) {
        console.error('Stream error:', err);
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== convId) return c;
            const msgs = [...c.messages];
            const lastMsg = msgs[msgs.length - 1];
            if (lastMsg && lastMsg.role === 'assistant' && !lastMsg.content) {
              msgs[msgs.length - 1] = {
                ...lastMsg,
                content: 'Sorry, an error occurred. Please try again.',
              };
            }
            return { ...c, messages: msgs };
          })
        );
      } finally {
        setIsStreaming(false);
      }
    },
    [activeConvId, activeConv, isStreaming]
  );

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleTextareaChange = (e) => {
    setInput(e.target.value);
    const ta = e.target;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 96) + 'px';
  };

  const showWelcome = messages.length === 0;

  return (
    <div className="app-container">
      <Sidebar
        conversations={conversations}
        activeConvId={activeConvId}
        isOpen={sidebarOpen}
        onNewChat={createNewChat}
        onSelectConversation={(id) => {
          setActiveConvId(id);
          setSidebarOpen(false);
        }}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main area */}
      <div className="main-area">
        <div className="header">
          <button className="hamburger-btn" onClick={() => setSidebarOpen((o) => !o)}>
            &#9776;
          </button>
          <span className="header-title">Claude Assistant</span>
        </div>

        {showWelcome ? (
          <WelcomeScreen onSendMessage={sendMessage} />
        ) : (
          <div className="messages-container">
            {messages.map((msg, i) => (
              <MessageBubble
                key={i}
                role={msg.role}
                content={msg.content}
                isStreaming={
                  isStreaming && i === messages.length - 1 && msg.role === 'assistant'
                }
              />
            ))}
            <div ref={messagesEndRef} />
          </div>
        )}

        <div className="input-area">
          <div className="input-wrapper">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={handleTextareaChange}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              rows={1}
              disabled={isStreaming}
            />
            <button
              className="send-btn"
              onClick={() => sendMessage(input)}
              disabled={isStreaming || !input.trim()}
            >
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
