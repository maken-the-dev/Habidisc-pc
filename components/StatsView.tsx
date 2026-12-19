import { Habit } from '../types/habit';
import { getLast7DaysStats, getWeekdayShort, getCurrentStreak, getLongestStreak, getCompletionRate } from '../utils/habitHelpers';
import { Card } from './ui/card';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Flame, Target, TrendingUp, Calendar } from 'lucide-react';

interface StatsViewProps {
  habits: Habit[];
}

export function StatsView({ habits }: StatsViewProps) {
  const last7Days = getLast7DaysStats(habits);
  
  const chartData = last7Days.map(stat => ({
    day: getWeekdayShort(stat.date),
    completed: stat.completed,
    total: stat.total,
    percentage: stat.total > 0 ? Math.round((stat.completed / stat.total) * 100) : 0,
  }));

  const totalStreaks = habits.reduce((sum, habit) => sum + getCurrentStreak(habit), 0);
  const avgCompletion = habits.length > 0
    ? Math.round(habits.reduce((sum, habit) => sum + getCompletionRate(habit), 0) / habits.length)
    : 0;
  const bestStreak = habits.length > 0
    ? Math.max(...habits.map(habit => getLongestStreak(habit)))
    : 0;

  return (
    <div className="space-y-4">
      <h2>Your Progress</h2>
      
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 bg-gradient-to-br from-orange-50 to-red-50">
          <div className="flex items-center gap-2 text-orange-600 mb-1">
            <Flame className="w-5 h-5" />
            <span className="text-sm">Active Streaks</span>
          </div>
          <div className="text-3xl">{totalStreaks}</div>
        </Card>

        <Card className="p-4 bg-gradient-to-br from-blue-50 to-cyan-50">
          <div className="flex items-center gap-2 text-blue-600 mb-1">
            <Target className="w-5 h-5" />
            <span className="text-sm">Avg Completion</span>
          </div>
          <div className="text-3xl">{avgCompletion}%</div>
        </Card>

        <Card className="p-4 bg-gradient-to-br from-purple-50 to-pink-50">
          <div className="flex items-center gap-2 text-purple-600 mb-1">
            <TrendingUp className="w-5 h-5" />
            <span className="text-sm">Best Streak</span>
          </div>
          <div className="text-3xl">{bestStreak}</div>
        </Card>

        <Card className="p-4 bg-gradient-to-br from-green-50 to-emerald-50">
          <div className="flex items-center gap-2 text-green-600 mb-1">
            <Calendar className="w-5 h-5" />
            <span className="text-sm">Total Habits</span>
          </div>
          <div className="text-3xl">{habits.length}</div>
        </Card>
      </div>

      {habits.length > 0 && (
        <Card className="p-4">
          <h3 className="mb-4">Last 7 Days</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="day" stroke="#888" />
              <YAxis stroke="#888" />
              <Tooltip 
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    return (
                      <div className="bg-white p-3 rounded-lg shadow-lg border">
                        <p className="text-sm">
                          <span className="text-green-600">{payload[0].value}</span>
                          {' / '}
                          <span className="text-gray-600">{payload[0].payload.total}</span>
                          {' habits'}
                        </p>
                        <p className="text-sm text-gray-500">
                          {payload[0].payload.percentage}% completed
                        </p>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Bar dataKey="completed" fill="#10b981" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      )}

      {habits.length === 0 && (
        <Card className="p-8 text-center">
          <div className="text-gray-400 mb-2">📊</div>
          <p className="text-gray-500">Add your first habit to see stats!</p>
        </Card>
      )}
    </div>
  );
}
