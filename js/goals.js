// Goals Module

class Goals {
    async loadGoals() {
        const goals = await db.getAllGoals();
        const trades = await db.getAllTrades();
        const grid = document.getElementById('goalsGrid');
        if (!grid) return;

        if (goals.length === 0) {
            grid.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;">
                <h3>No goals yet</h3>
                <p>Set trading goals to stay focused and disciplined</p>
                <button class="btn btn-primary" onclick="goals.showGoalModal()">Add Your First Goal</button>
            </div>`;
            return;
        }

        const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
        const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s ?? ''));
        grid.innerHTML = goals.map(g => {
            let progress = 0;
            let current = 0;
            let target = g.target || 0;

            if (g.type === 'trades') {
                current = trades.length;
                progress = target > 0 ? Math.min(100, (current / target) * 100) : 0;
            } else if (g.type === 'wins') {
                current = trades.filter(t => t.profitLoss > 0).length;
                progress = target > 0 ? Math.min(100, (current / target) * 100) : 0;
            } else {
                progress = g.progress || 0;
                current = Math.round((progress / 100) * target);
            }

            const qid = `'${String(g.id).replace(/'/g, "\\'")}'`;
            const pct = Math.max(0, Math.min(100, Math.round(progress)));
            return `
            <div class="goal-card">
                <div class="goal-header">
                    <div class="goal-title">${esc(g.title)}</div>
                    <button type="button" class="table-action-btn delete" title="Delete goal" aria-label="Delete goal" onclick="goals.deleteGoal(${qid})"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                </div>
                <div class="goal-progress">
                    <div class="progress-bar"><div class="progress-fill" style="width:${reduced ? pct : 0}%;transition:width 0.9s cubic-bezier(0.22,1,0.36,1);" data-target="${pct}%"></div></div>
                    <div class="progress-text"><span>${current} / ${target}</span><span class="goal-pct">${pct}%</span></div>
                </div>
                <div class="goal-meta"><span>Type: ${esc(g.type)}</span><span>Deadline: ${esc(g.deadline ? formatDate(g.deadline) : 'None')}</span></div>
                ${g.type === 'custom' ? `<div style="display:flex;gap:.5rem;margin-top:.75rem;">
                    <button type="button" class="btn btn-secondary" style="min-height:32px;padding:.25rem .7rem;font-size:.78rem;" onclick="goals.stepGoal(${qid}, 1)">+1</button>
                    <button type="button" class="btn btn-text" style="min-height:32px;padding:.25rem .7rem;font-size:.78rem;" onclick="goals.stepGoal(${qid}, -1)">-1</button>
                </div>` : ''}
            </div>`;
        }).join('');

        if (typeof window.tvResetCountUps === 'function') window.tvResetCountUps(grid);
        if (typeof window.tvRunCountUps === 'function') window.tvRunCountUps(grid);
        if (typeof window.tvAnimateMeters === 'function') {
            window.tvResetMeters && window.tvResetMeters(grid);
            window.tvAnimateMeters(grid);
        } else if (!reduced) {
            void grid.getBoundingClientRect().width;
            requestAnimationFrame(() => requestAnimationFrame(() => {
                grid.querySelectorAll('.progress-fill[data-target]').forEach(fill => {
                    fill.style.width = fill.dataset.target || '0%';
                });
            }));
        }
    }

    async stepGoal(id, delta) {
        try {
            const all = await db.getAllGoals();
            const g = all.find(x => String(x.id) === String(id));
            if (!g || !g.target) return;
            const target = Math.max(1, parseInt(g.target, 10) || 1);
            const curCount = Math.round(((g.progress || 0) / 100) * target);
            const nextCount = Math.max(0, Math.min(target, curCount + delta));
            const nextProgress = Math.round((nextCount / target) * 100);
            await db.updateGoal({ id: g.id, progress: nextProgress });
            this.loadGoals();
        } catch (err) {
            showToast('Could not update goal: ' + (err.message || err), 'error');
        }
    }

    showGoalModal() {
        const overlay = document.getElementById('modalOverlay');
        if (!overlay || overlay.classList.contains('active')) return;
        overlay.innerHTML = '';
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-header"><h2>Add Goal</h2><button class="modal-close" onclick="app.closeModal()">✕</button></div>
            <div class="modal-body">
                <form id="goalForm">
                    <div class="form-group"><label>Goal Title *</label><input type="text" class="form-control" name="title" required></div>
                    <div class="form-group"><label>Type</label><select class="form-control" name="type"><option value="trades">Number of Trades</option><option value="wins">Number of Wins</option><option value="custom">Custom Progress</option></select></div>
                    <div class="form-group"><label>Target *</label><input type="number" class="form-control" name="target" min="1" required></div>
                    <div class="form-group"><label>Deadline</label><input type="date" class="form-control" name="deadline"></div>
                </form>
            </div>
            <div class="modal-footer">
                <button class="btn btn-secondary" onclick="app.closeModal()">Cancel</button>
                <button class="btn btn-primary" id="saveGoalBtn">Save</button>
            </div>
        `;
        overlay.appendChild(modal);
        overlay.classList.add('active');

        const form = document.getElementById('goalForm');
        const btn = document.getElementById('saveGoalBtn');
        const submit = async () => {
            if (btn.disabled) return;
            if (!form.checkValidity()) { form.reportValidity(); return; }
            const data = Object.fromEntries(new FormData(form).entries());
            data.target = Math.max(1, parseInt(data.target, 10) || 1);
            data.progress = 0;
            btn.disabled = true; btn.textContent = 'Saving…';
            try {
                await db.addGoal(data);
                showToast('Goal added!');
                app.closeModal();
                this.loadGoals();
            } catch (err) {
                showToast('Could not save goal: ' + (err.message || err), 'error');
            } finally {
                btn.disabled = false; btn.textContent = 'Save';
            }
        };
        btn.onclick = submit;
        form.onsubmit = (e) => { e.preventDefault(); submit(); };
    }

    async deleteGoal(id) {
        if (await confirmDialog('Delete this goal?')) {
            try {
                await db.deleteGoal(id);
                showToast('Goal deleted');
                this.loadGoals();
            } catch (err) {
                showToast('Could not delete goal: ' + (err.message || err), 'error');
            }
        }
    }
}

const goals = new Goals();