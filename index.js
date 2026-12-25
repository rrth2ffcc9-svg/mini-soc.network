const API_URL = 'https://gorest.co.in/public/v3';
const PAGE_SIZE = 20;

const toast = document.querySelector('.toast');
const navigation = document.querySelector('.navigation');
const currentAvatar = document.querySelector('.current-avatar');
const currentName = document.querySelector('.current-name');
const currentEmail = document.querySelector('.current-email');
const auth = document.querySelector('.auth');
const app = document.querySelector('.app');
const authTabs = document.querySelectorAll('.auth-tab');
const authForms = document.querySelectorAll('.auth-form');
const pages = document.querySelectorAll('.page');
const filterForm = document.querySelector('.filter-form');
const authorSelect = document.querySelector('.author-select');
const postsContainer = document.querySelector('.posts');
const emptyPosts = document.querySelector('.empty-posts');
const pagination = document.querySelector('.pagination');
const usersContainer = document.querySelector('.users');
const moreBtn = document.querySelector('.more-btn');
const postPage = document.querySelector('[data-name="post"]');
const fullPost = document.querySelector('.full-post');
const authorAvatar = document.querySelector('.author-avatar');
const authorName = document.querySelector('.author-name');
const authorEmail = document.querySelector('.author-email');
const commentsContainer = document.querySelector('.comments');
const emptyComments = document.querySelector('.empty-comments');

let user = JSON.parse(localStorage.getItem('user'));
let likes = JSON.parse(localStorage.getItem('likes')) || [];
let page = 1;
let cursor = null;
let users = [];
let toastTimer = null;

const api = axios.create({ baseURL: API_URL });

const getToken = () => {
    const cookie = document.cookie.split('; ').find(el => el.startsWith('token='));
    if (!cookie) return '';
    return decodeURIComponent(cookie.slice('token='.length));
};

const setToken = (token) => document.cookie = `token=${encodeURIComponent(token)}; max-age=604800; path=/; SameSite=Strict`;

const clearToken = () => document.cookie = 'token=; max-age=0; path=/';

api.interceptors.request.use((config) => {
    const token = getToken();
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

const send = (form, config) => {
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    return api(config)
        .then(({ data }) => data)
        .finally(() => button.disabled = false);
};

const showToast = (text) => {
    toast.textContent = text;
    toast.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.style.display = 'none', 4000);
};

const showError = ({ response, message }) => {
    if (!response) {
        showToast(`Ошибка сети: ${message}`);
        return;
    }
    const { status, data } = response;
    if (status === 401) {
        showToast('Токен неверный или просрочен');
        return;
    }
    const details = data?.errors?.map(({ pointer, detail }) => `${pointer}: ${detail}`).join('; ');
    showToast(`Ошибка ${status}: ${details || data?.detail || message}`);
};

const formatDate = (date) => new Date(date).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
});

const getLetter = (name = '?') => name.at(0).toUpperCase();

const showUser = () => {
    currentAvatar.textContent = getLetter(user.name);
    currentName.textContent = user.name;
    currentEmail.textContent = user.email;
};

const showTab = (name) => {
    authTabs.forEach(tab => tab.classList.toggle('active', tab.dataset.tab === name));
    authForms.forEach(form => form.style.display = form.dataset.name === name ? 'flex' : 'none');
};

const showAuth = () => {
    app.style.display = 'none';
    auth.style.display = 'flex';
    showTab('login');
};

const showPage = (name) => {
    pages.forEach(el => el.style.display = el.dataset.name === name ? 'block' : 'none');
    navigation.querySelectorAll('.navigation-link').forEach(link => {
        link.classList.toggle('active', link.dataset.page === name);
    });
    window.scrollTo(0, 0);
};

const createPostCard = ({ id, title, body, status, created_at, user_id, user: author }) => {
    const card = document.createElement('article');
    card.className = 'card post-card';
    card.dataset.type = 'post-open';
    card.dataset.id = id;
    card.innerHTML = `
        <div class="post-top">
            <div class="avatar"></div>
            <div class="post-meta">
                <span class="post-author"></span>
                <span class="post-date"></span>
            </div>
            <span class="badge">На рассмотрении</span>
        </div>
        <h3 class="post-title"></h3>
        <p class="post-body"></p>
        <div class="post-actions">
            <button class="like-btn" type="button" data-type="like"><i class="fa-solid fa-heart"></i></button>
            <button class="comment-btn" type="button" data-type="post-open"><i class="fa-solid fa-comment"></i></button>
            <button class="delete-btn" type="button" data-type="delete" title="Удалить пост"><i class="fa-solid fa-trash"></i></button>
        </div>
    `;
    card.querySelector('.avatar').textContent = getLetter(author?.name);
    card.querySelector('.post-author').textContent = author?.name || 'Неизвестный автор';
    card.querySelector('.post-date').textContent = formatDate(created_at);
    card.querySelector('.badge').style.display = status === 'draft' ? 'inline-block' : 'none';
    card.querySelector('.post-title').textContent = title;
    card.querySelector('.post-body').textContent = body;
    card.querySelector('.like-btn').classList.toggle('active', likes.includes(id));
    card.querySelector('.delete-btn').style.display = user_id === user.id ? 'block' : 'none';
    return card;
};

const renderPagination = (total) => {
    const lastPage = Math.max(Math.ceil(total / PAGE_SIZE), 1);
    const numbers = pagination.querySelectorAll('.page-number');
    const start = Math.max(Math.min(page - 2, lastPage - numbers.length + 1), 1);

    numbers.forEach((button, index) => {
        const number = start + index;
        button.textContent = number;
        button.dataset.number = number;
        button.style.display = number > lastPage ? 'none' : 'block';
        button.classList.toggle('active', number === page);
    });
    pagination.querySelector('[data-step="-1"]').disabled = page === 1;
    pagination.querySelector('[data-step="1"]').disabled = page >= lastPage;
};

const loadPosts = () => {
    const { status, user: author, sort } = Object.fromEntries(new FormData(filterForm));
    const params = {
        include: 'user',
        sort,
        'filter[status]': status,
        'page[number]': page,
        'page[size]': PAGE_SIZE,
        'page[count]': true,
    };
    if (author) {
        params['filter[user_id]'] = author;
    }

    postsContainer.textContent = '';
    emptyPosts.style.display = 'none';
    api.get('/posts', { params })
        .then(({ data: { data, meta } }) => {
            postsContainer.append(...data.map(post => createPostCard(post)));
            emptyPosts.style.display = data.length ? 'none' : 'block';
            renderPagination(meta.total ?? (page + +meta.has_more) * PAGE_SIZE);
        })
        .catch(showError);
};

const renderUsers = () => {
    const sortedUsers = users.toSorted((a, b) => a.name.localeCompare(b.name));
    const rows = sortedUsers.map(({ name, email, status }) => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td class="user-name"></td>
            <td class="user-email"></td>
            <td><span class="user-status"></span></td>
        `;
        row.querySelector('.user-name').textContent = name;
        row.querySelector('.user-email').textContent = email;
        row.querySelector('.user-status').textContent = status === 'active' ? 'Активен' : 'Неактивен';
        row.querySelector('.user-status').dataset.status = status;
        return row;
    });
    usersContainer.replaceChildren(...rows);

    const selected = authorSelect.value;
    const options = sortedUsers.map(({ id, name }) => new Option(name, id));
    authorSelect.replaceChildren(authorSelect.options[0], ...options);
    authorSelect.value = selected;
};

const loadUsers = () => {
    const params = { 'page[size]': 100 };
    if (cursor) {
        params['page[after]'] = cursor;
    }

    moreBtn.disabled = true;
    api.get('/users', { params })
        .then(({ data: { data, meta } }) => {
            users = [...users, ...data];
            cursor = meta.next_cursor;
            moreBtn.style.display = meta.has_more ? 'block' : 'none';
            renderUsers();
        })
        .catch(showError)
        .finally(() => moreBtn.disabled = false);
};

const createComment = ({ body, created_at, user: author }) => {
    const comment = document.createElement('div');
    comment.className = 'comment';
    comment.innerHTML = `
        <div class="avatar"></div>
        <div class="comment-content">
            <span class="comment-author"></span>
            <p class="comment-body"></p>
        </div>
    `;
    comment.querySelector('.avatar').textContent = getLetter(author?.name);
    comment.querySelector('.comment-author').textContent = `${author?.name || 'Аноним'} · ${formatDate(created_at)}`;
    comment.querySelector('.comment-body').textContent = body;
    return comment;
};

const openPost = (id) => {
    showPage('post');
    postPage.style.visibility = 'hidden';

    Promise.all([
        api.get(`/posts/${id}`, { params: { include: 'user' } }),
        api.get('/comments', { params: { 'filter[post_id]': id, include: 'user', sort: 'created_at', 'page[size]': 100 } }),
    ])
        .then(([{ data: post }, { data: { data: comments } }]) => {
            const { title, body, status, created_at, user: author } = post;
            fullPost.dataset.id = id;
            fullPost.querySelector('.post-date').textContent = formatDate(created_at);
            fullPost.querySelector('.badge').style.display = status === 'draft' ? 'inline-block' : 'none';
            fullPost.querySelector('.post-title').textContent = title;
            fullPost.querySelector('.post-body').textContent = body;

            authorAvatar.textContent = getLetter(author?.name);
            authorName.textContent = author?.name || 'Неизвестный автор';
            authorEmail.textContent = author?.email || '';

            commentsContainer.replaceChildren(...comments.map(comment => createComment(comment)));
            emptyComments.style.display = comments.length ? 'none' : 'block';
            postPage.style.visibility = 'visible';
        })
        .catch(showError);
};

const reload = () => {
    page = 1;
    cursor = null;
    users = [];
    filterForm.reset();
    loadPosts();
    loadUsers();
};

const enter = (loggedUser) => {
    user = loggedUser;
    localStorage.setItem('user', JSON.stringify(user));
    auth.style.display = 'none';
    app.style.display = 'block';
    showUser();
    showPage('feed');
    reload();
};

const clickHandlers = {
    'auth-tab': (target) => showTab(target.dataset.tab),
    page: (target) => showPage(target.dataset.page),
    'page-number': (target) => {
        page = +target.dataset.number;
        loadPosts();
    },
    'page-step': (target) => {
        page += +target.dataset.step;
        loadPosts();
    },
    'more-users': loadUsers,
    like: (target) => {
        const { id } = target.closest('.post-card').dataset;
        likes = likes.includes(id) ? likes.filter(el => el !== id) : [...likes, id];
        localStorage.setItem('likes', JSON.stringify(likes));
        target.classList.toggle('active', likes.includes(id));
    },
    logout: () => {
        clearToken();
        user = null;
        localStorage.removeItem('user');
        authForms.forEach(form => form.reset());
        showAuth();
    },
    delete: (target) => {
        if (!confirm('Удалить пост?')) return;
        const card = target.closest('.post-card');
        api.delete(`/posts/${card.dataset.id}`)
            .then(() => {
                card.remove();
                emptyPosts.style.display = postsContainer.children.length ? 'none' : 'block';
                showToast('Пост удалён');
            })
            .catch(showError);
    },
    'post-open': (target) => openPost(target.closest('.post-card').dataset.id),
};

const submitHandlers = {
    login: (form) => {
        const { email, token } = Object.fromEntries(new FormData(form));
        setToken(token.trim());
        send(form, { url: '/users', params: { 'filter[email]': email.trim().toLowerCase() } })
            .then(({ data: [found] }) => {
                if (!found) {
                    clearToken();
                    showToast('Пользователь с таким email не найден');
                    return;
                }
                enter(found);
            })
            .catch((error) => {
                clearToken();
                showError(error);
            });
    },
    register: (form) => {
        const { name, email, token } = Object.fromEntries(new FormData(form));
        setToken(token.trim());
        send(form, { method: 'post', url: '/users', data: { name: name.trim(), email: email.trim().toLowerCase() } })
            .then(enter)
            .catch((error) => {
                clearToken();
                showError(error);
            });
    },
    post: (form) => {
        const { title, body, status } = Object.fromEntries(new FormData(form));
        send(form, { method: 'post', url: '/posts', data: { user_id: user.id, title: title.trim(), body: body.trim(), status } })
            .then(() => {
                form.reset();
                filterForm.reset();
                page = 1;
                showToast('Пост создан');
                showPage('feed');
                loadPosts();
            })
            .catch(showError);
    },
    comment: (form) => {
        const { body } = Object.fromEntries(new FormData(form));
        send(form, { method: 'post', url: '/comments', data: { post_id: fullPost.dataset.id, user_id: user.id, body: body.trim() } })
            .then((comment) => {
                form.reset();
                commentsContainer.append(createComment({ created_at: new Date().toISOString(), ...comment, user }));
                emptyComments.style.display = 'none';
            })
            .catch(showError);
    },
};

document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-type]');
    if (!target) return;
    const handler = clickHandlers[target.dataset.type];
    if (!handler) return;
    e.preventDefault();
    handler(target);
});

document.addEventListener('submit', (e) => {
    e.preventDefault();
    const handler = submitHandlers[e.target.dataset.type];
    if (!handler) return;
    handler(e.target);
});

filterForm.addEventListener('change', () => {
    page = 1;
    loadPosts();
});

if (user && getToken()) {
    enter(user);
} else {
    showAuth();
}
