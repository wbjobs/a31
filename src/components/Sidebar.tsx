import { NavLink } from 'react-router-dom';
import { Upload, Film, Droplets, Download } from 'lucide-react';

const navItems = [
  { to: '/', icon: Upload, label: '上传解码' },
  { to: '/frames', icon: Film, label: '帧浏览' },
  { to: '/watermark', icon: Droplets, label: '自动水印' },
  { to: '/export', icon: Download, label: '导出对比' },
];

export default function Sidebar() {
  return (
    <aside className="fixed left-0 top-0 h-screen w-16 bg-[#0f0f1a] border-r border-border flex flex-col items-center py-4 z-50">
      <div className="text-accent font-mono font-bold text-lg mb-8">FV</div>
      <nav className="flex flex-col gap-2 flex-1">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `group relative flex items-center justify-center w-10 h-10 rounded-lg transition-all duration-200 ${
                isActive
                  ? 'bg-card text-accent glow-green'
                  : 'text-text-secondary hover:bg-card hover:text-accent glow-green-hover'
              }`
            }
          >
            <Icon size={20} />
            <span className="absolute left-full ml-3 px-2 py-1 bg-card text-text-primary text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none border border-border z-50">
              {label}
            </span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
