// --- app.js ---
// This file controls the entire frontend application logic.

document.addEventListener('DOMContentLoaded', () => {
    // --- CONFIGURATION ---
    const API_BASE_URL = 'http://localhost/project-management/api.php';

    // --- DOM ELEMENTS ---
    const loginView = document.getElementById('login-view');
    const dashboardView = document.getElementById('dashboard-view');
    const appContent = document.getElementById('app-content');
    const navLinks = document.getElementById('nav-links');
    const loginForm = document.getElementById('login-form');
    const facultyBtn = document.getElementById("facultyBtn");
    const studentBtn = document.getElementById("studentBtn");
    const loginTitle = document.getElementById("loginTitle");
    const passwordInput = document.getElementById("passwordInput");
    const showPasswordCheck = document.getElementById('showPasswordCheck');
    const studyTipContent = document.getElementById("study-tip-content");
    const errorMessageDiv = document.getElementById('error-message');

    // --- STATE ---
    let currentUser = null;

    // --- CORE APP FLOW ---

    function showLoginView() {
        dashboardView.classList.add('hidden');
        loginView.classList.remove('hidden');
        loginView.classList.add('flex');
        document.body.style.backgroundImage = `url('https://placehold.co/1920x1080/0f172a/0f172a?text=')`;
    }

    function showDashboardView() {
        loginView.classList.add('hidden');
        loginView.classList.remove('flex');
        dashboardView.classList.remove('hidden');
        document.body.style.backgroundImage = 'none';
    }

    function updateNav() {
        if (currentUser) {
            navLinks.innerHTML = `
                <div class="flex items-center space-x-4">
                    <span class="text-gray-700">Welcome, <strong>${currentUser.full_name}</strong> (${currentUser.role})</span>
                    <button id="logout-btn" class="px-3 py-1 text-sm font-medium text-white bg-red-500 rounded-md hover:bg-red-600">Logout</button>
                </div>
            `;
            document.getElementById('logout-btn').addEventListener('click', handleLogout);
        } else {
            navLinks.innerHTML = '';
        }
    }

    async function handleLogin(e) {
        e.preventDefault();
        errorMessageDiv.classList.add('hidden');
        const data = {
            user_id: document.getElementById('loginId').value,
            password: passwordInput.value
        };
        try {
            const response = await fetch(`${API_BASE_URL}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || 'Login failed.');
            sessionStorage.setItem('currentUser', JSON.stringify(result.user));
            currentUser = result.user;
            if (currentUser.role === 'admin') {
                loadDashboard('views/admin_dashboard.html', setupAdminDashboard);
            } else {
                loadDashboard('views/student_dashboard.html', setupStudentDashboard);
            }
        } catch (error) {
            errorMessageDiv.textContent = error.message;
            errorMessageDiv.classList.remove('hidden');
        }
    }

    async function loadDashboard(viewPath, setupFunction) {
        try {
            const response = await fetch(viewPath);
            if (!response.ok) throw new Error(`Failed to load view: ${viewPath}`);
            appContent.innerHTML = await response.text();
            showDashboardView();
            updateNav();
            if (setupFunction) setupFunction();
        } catch (error) {
            appContent.innerHTML = `<p class="text-red-500 text-center">${error.message}</p>`;
        }
    }

    function handleLogout() {
        sessionStorage.removeItem('currentUser');
        currentUser = null;
        appContent.innerHTML = '';
        loginForm.reset();
        showLoginView();
    }

    // --- LOGIN PAGE FUNCTIONS ---

    function togglePasswordVisibility() {
        passwordInput.type = showPasswordCheck.checked ? "text" : "password";
    }

    function switchRole(selectedRole) {
        const activeClasses = ['bg-purple-600', 'text-white'];
        const inactiveClasses = ['bg-purple-100', 'text-purple-700'];
        if (selectedRole === 'faculty') {
            loginTitle.textContent = "Faculty Login";
            facultyBtn.classList.add(...activeClasses);
            facultyBtn.classList.remove(...inactiveClasses);
            studentBtn.classList.add(...inactiveClasses);
            studentBtn.classList.remove(...activeClasses);
        } else {
            loginTitle.textContent = "Student Login";
            studentBtn.classList.add(...activeClasses);
            studentBtn.classList.remove(...inactiveClasses);
            facultyBtn.classList.add(...inactiveClasses);
            facultyBtn.classList.remove(...activeClasses);
        }
    }

    async function fetchStudyTip() {
        const prompt = "Generate a concise, one-sentence study tip for a college student in India.";
        const apiKey = "";
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;
        const payload = { contents: [{ parts: [{ text: prompt }] }] };
        try {
            const response = await fetch(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            if (!response.ok) throw new Error('API response not OK.');
            const result = await response.json();
            const tip = result?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
            if (tip) {
                studyTipContent.textContent = tip;
                studyTipContent.classList.add('fade-in');
            } else {
                throw new Error('Invalid API response structure.');
            }
        } catch (error) {
            console.error("Gemini API Error:", error);
            studyTipContent.textContent = "Could not fetch a tip. Remember to review your notes regularly!";
        }
    }

    // --- DASHBOARD SETUP FUNCTIONS ---

    function setupAdminDashboard() {
        const addBtn = document.getElementById('add-team-btn');
        const modal = document.getElementById('team-modal');
        const closeBtn = document.getElementById('close-modal-btn');
        const teamForm = document.getElementById('team-form');

        if(addBtn) addBtn.onclick = () => openAddModal();
        if(closeBtn) closeBtn.onclick = () => modal.classList.add('hidden');
        if(modal) window.onclick = (event) => {
            if (event.target == modal) modal.classList.add('hidden');
        };
        if(teamForm) teamForm.addEventListener('submit', handleSaveTeam);
        
        loadAdminTeams();
    }

    async function loadAdminTeams() {
        try {
            const response = await fetch(`${API_BASE_URL}/admin-dashboard`);
            const teams = await response.json();
            const tableBody = document.getElementById('admin-teams-table');
            if(!tableBody) return;
            tableBody.innerHTML = '';
            if (teams.length === 0) {
                tableBody.innerHTML = `<tr><td colspan="6" class="text-center p-4">No teams found.</td></tr>`;
                return;
            }
            teams.forEach(team => {
                const row = document.createElement('tr');
                row.className = 'bg-white border-b hover:bg-gray-50';
                row.innerHTML = `
                    <td class="px-6 py-4 font-medium text-gray-900">${team.team_name}</td>
                    <td class="px-6 py-4">${team.project_title}</td>
                    <td class="px-6 py-4 text-xs">${team.members || 'No members'}</td>
                    <td class="px-6 py-4"><span class="px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(team.project_status)}">${team.project_status}</span></td>
                    <td class="px-6 py-4">${team.marks}</td>
                    <td class="px-6 py-4 text-center">
                        <button class="font-medium text-blue-600 hover:underline mr-3 edit-btn" data-id="${team.id}">Edit / Evaluate</button>
                        <button class="font-medium text-red-600 hover:underline delete-btn" data-id="${team.id}">Delete</button>
                    </td>
                `;
                tableBody.appendChild(row);
            });
            tableBody.querySelectorAll('.edit-btn').forEach(btn => btn.addEventListener('click', (e) => openEditModal(e.target.dataset.id)));
            tableBody.querySelectorAll('.delete-btn').forEach(btn => btn.addEventListener('click', (e) => handleDeleteTeam(e.target.dataset.id)));
        } catch (error) { console.error('Failed to load admin teams:', error); }
    }

    function openAddModal() {
        const modal = document.getElementById('team-modal');
        const teamForm = document.getElementById('team-form');
        teamForm.reset();
        document.getElementById('team-id').value = '';
        document.getElementById('modal-title').textContent = 'Add New Team';
        document.getElementById('evaluation-fields').classList.add('hidden');
        document.getElementById('student-search-input').value = ''; // Clear search
        populateStudentSelector();
        modal.classList.remove('hidden');
    }
    
    async function openEditModal(teamId) {
        try {
            const response = await fetch(`${API_BASE_URL}/teams?id=${teamId}`);
            if (!response.ok) throw new Error('Failed to fetch team details.');
            const team = await response.json();

            const modal = document.getElementById('team-modal');
            document.getElementById('modal-title').textContent = `Edit Team: ${team.team_name}`;
            document.getElementById('team-id').value = team.id;
            document.getElementById('team-name').value = team.team_name;
            document.getElementById('project-title').value = team.project_title;
            document.getElementById('project-status').value = team.project_status;
            document.getElementById('marks').value = team.marks;
            document.getElementById('student-search-input').value = ''; // Clear search
            
            document.getElementById('evaluation-fields').classList.remove('hidden');
            populateStudentSelector(teamId);
            modal.classList.remove('hidden');
        } catch (error) {
            alert(error.message);
        }
    }

    async function populateStudentSelector(teamId = null) {
        const selectorDiv = document.getElementById('student-selector');
        const searchInput = document.getElementById('student-search-input');
        selectorDiv.innerHTML = '<p class="text-gray-400">Loading students...</p>';

        try {
            const [unassignedRes, teamMembersRes] = await Promise.all([
                fetch(`${API_BASE_URL}/students?unassigned=true`),
                teamId ? fetch(`${API_BASE_URL}/students?team_id=${teamId}`) : Promise.resolve({ ok: true, json: () => Promise.resolve([]) })
            ]);

            if (!unassignedRes.ok || !teamMembersRes.ok) throw new Error('Failed to fetch student lists.');

            const unassignedStudents = await unassignedRes.json();
            const teamMembers = await teamMembersRes.json();
            
            const allStudents = [...teamMembers, ...unassignedStudents]; // Show team members first
            selectorDiv.innerHTML = '';

            if (allStudents.length === 0) {
                selectorDiv.innerHTML = '<p class="text-gray-500">No available students to assign.</p>';
                return;
            }
            
            const memberIds = new Set(teamMembers.map(s => s.user_id));

            allStudents.forEach(student => {
                const isChecked = memberIds.has(student.user_id);
                const label = document.createElement('label');
                label.className = 'flex items-center space-x-2 p-1 rounded hover:bg-gray-100 cursor-pointer';
                label.innerHTML = `
                    <input type="checkbox" value="${student.user_id}" class="student-checkbox h-4 w-4 text-purple-600 focus:ring-purple-500 border-gray-300 rounded" ${isChecked ? 'checked' : ''}>
                    <span>${student.full_name} (${student.user_id})</span>
                `;
                selectorDiv.appendChild(label);
            });

            // Add event listener for the search filter
            searchInput.onkeyup = () => {
                const filter = searchInput.value.toLowerCase();
                const labels = selectorDiv.getElementsByTagName('label');
                for (let i = 0; i < labels.length; i++) {
                    const text = labels[i].textContent.toLowerCase();
                    if (text.includes(filter)) {
                        labels[i].style.display = "flex";
                    } else {
                        labels[i].style.display = "none";
                    }
                }
            };

        } catch (error) {
            selectorDiv.innerHTML = `<p class="text-red-500">${error.message}</p>`;
        }
    }
    
    async function handleSaveTeam(e) {
        e.preventDefault();
        const teamId = document.getElementById('team-id').value;
        const isUpdating = !!teamId;
        const selectedStudents = [];
        document.querySelectorAll('.student-checkbox:checked').forEach(checkbox => {
            selectedStudents.push(checkbox.value);
        });
        const data = {
            team_name: document.getElementById('team-name').value,
            project_title: document.getElementById('project-title').value,
            project_status: document.getElementById('project-status').value,
            marks: document.getElementById('marks').value,
            student_ids: selectedStudents
        };
        const url = isUpdating ? `${API_BASE_URL}/teams?id=${teamId}` : `${API_BASE_URL}/teams`;
        const method = isUpdating ? 'PUT' : 'POST';
        try {
            const response = await fetch(url, { method: method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message);
            alert(result.message);
            document.getElementById('team-modal').classList.add('hidden');
            loadAdminTeams();
        } catch (error) { alert(`Error: ${error.message}`); }
    }
    
    async function handleDeleteTeam(teamId) {
        if (!confirm('Are you sure you want to delete this team? This will unassign its members.')) return;
        try {
            const response = await fetch(`${API_BASE_URL}/teams?id=${teamId}`, { method: 'DELETE' });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message);
            alert(result.message);
            loadAdminTeams();
        } catch (error) { alert(`Error: ${error.message}`); }
    }

    async function setupStudentDashboard() {
        const user = currentUser;
        const detailsDiv = document.getElementById('student-project-details');
        if (!user || !user.team_id) {
            detailsDiv.innerHTML = '<p>You are not assigned to a team yet. Please contact your administrator.</p>';
            return;
        }
        document.getElementById('student-name').textContent = user.full_name;
        try {
            const response = await fetch(`${API_BASE_URL}/student-dashboard?team_id=${user.team_id}`);
            const data = await response.json();
            if (!response.ok) throw new Error(data.message);
            detailsDiv.innerHTML = `
                <h2 class="text-xl font-semibold mb-4">Project: ${data.project_title}</h2>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div><p class="text-sm text-gray-500">Team Name</p><p class="font-medium">${data.team_name}</p></div>
                    <div><p class="text-sm text-gray-500">Project Status</p><p class="font-medium"><span class="px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(data.project_status)}">${data.project_status}</span></p></div>
                    <div><p class="text-sm text-gray-500">Your Team Members</p><p class="font-medium">${data.members}</p></div>
                    <div><p class="text-sm text-gray-500">Marks Awarded</p><p class="text-2xl font-bold">${data.marks}/100</p></div>
                </div>
            `;
        } catch (error) { detailsDiv.innerHTML = `<p class="text-red-500">Error: ${error.message}</p>`; }
    }
    
    function getStatusColor(status) {
        switch (status) {
            case 'Completed': return 'bg-green-100 text-green-800';
            case 'On Process': return 'bg-yellow-100 text-yellow-800';
            case 'Not Started': return 'bg-red-100 text-red-800';
            default: return 'bg-gray-100 text-gray-800';
        }
    }

    // --- INITIALIZATION ---
    function init() {
        loginForm.addEventListener('submit', handleLogin);
        facultyBtn.addEventListener("click", () => switchRole('faculty'));
        studentBtn.addEventListener("click", () => switchRole('student'));
        showPasswordCheck.addEventListener('change', togglePasswordVisibility);

        const sessionUser = sessionStorage.getItem('currentUser');
        if (sessionUser) {
            currentUser = JSON.parse(sessionUser);
            if (currentUser.role === 'admin') {
                loadDashboard('views/admin_dashboard.html', setupAdminDashboard);
            } else {
                loadDashboard('views/student_dashboard.html', setupStudentDashboard);
            }
        } else {
            showLoginView();
            switchRole('faculty');
            fetchStudyTip();
        }
    }

    init();
});
