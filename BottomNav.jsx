import React from 'react';
import { Type, MapPin, Image as ImageIcon, FileText, LayoutTemplate } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'text', label: 'Text', icon: Type },
  { id: 'alamat', label: 'Alamat', icon: MapPin },
  { id: 'image', label: 'Gambar', icon: ImageIcon },
  { id: 'pdf', label: 'PDF', icon: FileText },
  { id: 'template', label: 'Template', icon: LayoutTemplate },
];

export default function BottomNav({ activeTab, onChange }) {
  return (
    <nav className="bg-white border-t border-slate-200 safe-bottom shrink-0 z-20">
      <div className="grid grid-cols-5">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              className={`py-2.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition active:bg-slate-100 ${
                active ? 'text-teal-700 font-bold' : 'text-slate-500'
              }`}
            >
              <div
                className={`px-3 py-1 rounded-full transition ${
                  active ? 'bg-teal-100 text-teal-800' : ''
                }`}
              >
                <Icon size={19} strokeWidth={active ? 2.4 : 1.9} />
              </div>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
