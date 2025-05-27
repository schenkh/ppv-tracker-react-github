
import React, { useState, useEffect } from 'react';
import './index.css';

const formatTime = (sec) => {
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) % 3600 / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
};

export default function App() {
  const today = new Date().toISOString().split('T')[0];
  const [purposes, setPurposes] = useState(() =>
    JSON.parse(localStorage.getItem('ppv-purposes')) || ['', '', '']
  );
  const [editingPurpose, setEditingPurpose] = useState(null);
  const [priorities, setPriorities] = useState(() =>
    JSON.parse(localStorage.getItem('ppv-priorities')) || []
  );
  const [times, setTimes] = useState(() =>
    JSON.parse(localStorage.getItem('ppv-times')) || {}
  );
  const [checklist, setChecklist] = useState(() =>
    JSON.parse(localStorage.getItem('ppv-checklist')) || []
  );
  const [checkStates, setCheckStates] = useState({});
  const [timers, setTimers] = useState({});
  const [activeTimer, setActiveTimer] = useState(null);
  const [newMVDItem, setNewMVDItem] = useState('');

  useEffect(() => {
    localStorage.setItem('ppv-purposes', JSON.stringify(purposes));
    localStorage.setItem('ppv-priorities', JSON.stringify(priorities));
    localStorage.setItem('ppv-times', JSON.stringify(times));
    localStorage.setItem('ppv-checklist', JSON.stringify(checklist));
  }, [purposes, priorities, times, checklist]);

  const handleStart = (name) => {
    if (activeTimer && activeTimer !== name) handleStop(activeTimer);
    if (timers[name]) return;
    const id = setInterval(() => {
      setTimes(prev => ({ ...prev, [name]: (prev[name] || 0) + 1 }));
    }, 1000);
    setTimers(prev => ({ ...prev, [name]: id }));
    setActiveTimer(name);
  };

  const handleStop = (name) => {
    clearInterval(timers[name]);
    setTimers(prev => {
      const updated = { ...prev };
      delete updated[name];
      return updated;
    });
    if (activeTimer === name) setActiveTimer(null);
  };

  const updatePurpose = (index, value) => {
    const copy = [...purposes];
    copy[index] = value;
    setPurposes(copy);
    setEditingPurpose(null);
  };

  const addPriority = () => {
    const name = prompt('Enter new priority:');
    if (name && !priorities.includes(name)) {
      setPriorities([...priorities, name]);
    }
  };

  const deletePriority = (name) => {
    setPriorities(priorities.filter(p => p !== name));
    setTimes(prev => {
      const updated = { ...prev };
      delete updated[name];
      return updated;
    });
    handleStop(name);
  };

  const toggleChecklist = (item) => {
    setCheckStates(prev => ({ ...prev, [item]: !prev[item] }));
  };

  const addChecklistItem = () => {
    if (newMVDItem.trim() !== '') {
      setChecklist([...checklist, newMVDItem.trim()]);
      setNewMVDItem('');
    }
  };

  const deleteChecklistItem = (item) => {
    setChecklist(checklist.filter(i => i !== item));
  };

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      {/* Purpose */}
      <div className="bg-white border p-4 shadow">
        <h2 className="text-lg font-bold mb-2">🎯 Purposes</h2>
        {purposes.map((p, i) => (
          <div key={i} className="mb-2 flex justify-between items-center">
            <span>{p || <em className="text-gray-400">No purpose</em>}</span>
            <button onClick={() => setEditingPurpose(i)} className="text-blue-500 text-sm">✏ Edit</button>
          </div>
        ))}
      </div>

      {editingPurpose !== null && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-10">
          <div className="bg-white p-6 rounded shadow max-w-md w-full">
            <h3 className="text-lg font-bold mb-2">Edit Purpose</h3>
            <textarea
              className="w-full border p-2"
              rows="3"
              value={purposes[editingPurpose]}
              onChange={e => updatePurpose(editingPurpose, e.target.value)}
            />
            <div className="text-right mt-2">
              <button
                onClick={() => setEditingPurpose(null)}
                className="text-sm text-gray-500 mr-4"
              >
                Cancel
              </button>
              <button
                onClick={() => updatePurpose(editingPurpose, purposes[editingPurpose])}
                className="px-4 py-1 bg-blue-500 text-white rounded text-sm"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Priorities */}
      <div className="bg-white border p-4 shadow">
        <h2 className="text-lg font-bold mb-2">🧭 Weekly Priorities</h2>
        {priorities.map(p => (
          <div key={p} className="flex justify-between items-center mb-2">
            <span className="inline-flex items-center gap-2">
              <span>{p}</span>
              {times[p] > 0 && (
                <span className="text-xs bg-green-100 text-green-700 px-2 rounded">✔ Tracked</span>
              )}
              {activeTimer === p && (
                <span className="text-xs bg-blue-100 text-blue-700 px-2 rounded animate-pulse">⏱ Active</span>
              )}
            </span>
            <button onClick={() => deletePriority(p)} className="text-red-500">❌</button>
          </div>
        ))}
        <button onClick={addPriority} className="text-sm text-blue-600 underline mt-2">+ Add Priority</button>
      </div>

      {/* Time Tracker */}
      <div className="bg-white border p-4 shadow">
        <h2 className="text-lg font-bold mb-2">⏱ Time Tracking</h2>
        {priorities.map(p => (
          <div key={p} className="flex justify-between items-center mb-2">
            <span>{p}</span>
            <span>{formatTime(times[p] || 0)}</span>
            <button onClick={() => handleStart(p)} className="bg-green-200 px-2 mx-1">▶</button>
            <button onClick={() => handleStop(p)} className="bg-red-200 px-2">■</button>
          </div>
        ))}
      </div>

      {/* MVD Checklist */}
      <div className="bg-white border p-4 shadow">
        <h2 className="text-lg font-bold mb-2">✅ MVD Checklist</h2>
        {checklist.map(item => (
          <div key={item} className="flex justify-between items-center mb-1">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={checkStates[item] || false}
                onChange={() => toggleChecklist(item)}
              />
              <span className={checkStates[item] ? 'line-through text-gray-400' : ''}>{item}</span>
            </label>
            <button onClick={() => deleteChecklistItem(item)} className="text-red-500 text-sm">❌</button>
          </div>
        ))}
        <div className="flex items-center gap-2 mt-2">
          <input
            className="border p-1 flex-1"
            placeholder="Add item..."
            value={newMVDItem}
            onChange={e => setNewMVDItem(e.target.value)}
          />
          <button onClick={addChecklistItem} className="bg-blue-500 text-white px-2">Add</button>
        </div>
      </div>
    </div>
  );
}
