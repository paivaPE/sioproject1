const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { engine } = require('express-handlebars');
const sequelize = require('./config/database');

const Usuario = require('./models/Usuario');
const MedidaDisciplinar = require('./models/MedidaDisciplinar');
const Ocorrencia = require('./models/Ocorrencia');
const ocorrenciaRoutes = require('./routes/ocorrenciaRoutes');
const medidaRoutes = require('./routes/medidaRoutes');

const app = express();

app.engine('handlebars', engine({
    runtimeOptions: {
        allowProtoPropertiesByDefault: true,
        allowProtoMethodsByDefault: true
    },
    helpers: {
        eq: (a, b) => String(a) === String(b),
        classeNivel: (nivel) => {
            const mapa = {
                'Leve': 'leve',
                'Médio': 'média',
                'Medio': 'média',
                'Grave': 'grave'
            };
            return mapa[nivel] || '';
        }
    }
}));
app.set('view engine', 'handlebars');
app.set('views', './views');

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static('public'));

app.use(session({
    secret: process.env.SESSION_SECRET || 'sio-segredo-academico-2026',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        maxAge: 1000 * 60 * 60 * 4
    }
}));

app.use((req, res, next) => {
    res.locals.usuarioLogado = req.session.usuario || null;
    next();
});

function exigirAutenticacao(req, res, next) {
    if (!req.session.usuario) {
        return res.redirect('/login');
    }
    next();
}

function exigirPerfil(...perfisPermitidos) {
    return (req, res, next) => {
        if (!req.session.usuario) {
            return res.redirect('/login');
        }
        if (!perfisPermitidos.includes(req.session.usuario.tipo)) {
            return res.status(403).send('Acesso negado para o seu perfil.');
        }
        next();
    };
}

// Entrada e Autenticação
app.get('/', (req, res) => {
    res.render('entrada');
});

app.get('/login', (req, res) => {
    if (req.session.usuario) {
        return res.redirect('/dashboard');
    }
    res.render('login', {
        erro: null,
        perfilSugerido: req.query.perfil || ''
    });
});

app.post('/login', async (req, res) => {
    try {
        const { login, senha } = req.body;
        const usuario = await Usuario.findOne({ where: { login: (login || '').trim() } });

        if (!usuario || !usuario.senha) {
            return res.render('login', { erro: 'Login ou senha inválidos.' });
        }

        const senhaValida = await bcrypt.compare(senha || '', usuario.senha);
        if (!senhaValida) {
            return res.render('login', { erro: 'Login ou senha inválidos.' });
        }

        req.session.usuario = {
            id: usuario.id,
            nome: usuario.nome,
            login: usuario.login,
            tipo: usuario.tipo,
            matricula: usuario.matricula
        };

        res.redirect('/dashboard');
    } catch (err) {
        console.error('Erro no login:', err);
        res.status(500).send('Erro ao autenticar usuário.');
    }
});

app.post('/logout', (req, res) => {
    req.session.destroy(() => {
        res.redirect('/login');
    });
});

// Dashboard SIO
app.get('/dashboard', exigirAutenticacao, async (req, res) => {
    try {
        const totalAlunos = await Usuario.count({ where: { tipo: 'estudante' } });
        const totalOcorrencias = await Ocorrencia.count();
        res.render('dashboard', { totalAlunos, totalOcorrencias });
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao carregar os contadores da Dashboard.');
    }
});

// Lista de Alunos
app.get('/alunos', exigirAutenticacao, async (req, res) => {
    try {
        const alunos = await Usuario.findAll({
            where: { tipo: 'estudante' },
            order: [['nome', 'ASC']]
        });
        res.render('alunos', { alunos });
    } catch (err) {
        console.error('Erro ao buscar alunos:', err);
        res.status(500).send('Erro ao listar alunos.');
    }
});

// Gerenciamento de Usuários (CRUD completo com hash de senha)
app.get('/usuarios', exigirAutenticacao, exigirPerfil('admin'), async (req, res) => {
    try {
        const usuarios = await Usuario.findAll({ order: [['id', 'ASC']] });
        res.render('usuarios', { usuarios });
    } catch (err) {
        console.error('Erro ao buscar usuários:', err);
        res.status(500).send('Erro ao listar usuários no banco.');
    }
});

app.post('/usuarios/novo', exigirAutenticacao, exigirPerfil('admin'), async (req, res) => {
    try {
        const { nome, login, senha, tipo, matricula } = req.body;
        const senhaHash = senha ? await bcrypt.hash(senha, 10) : null;

        await Usuario.create({
            nome,
            login: login ? login.trim() : null,
            senha: senhaHash,
            tipo,
            matricula
        });
        res.redirect('/usuarios');
    } catch (err) {
        console.error('Erro ao criar usuário:', err);
        res.status(500).send('Erro ao cadastrar novo usuário.');
    }
});

app.post('/usuarios/deletar/:id', exigirAutenticacao, exigirPerfil('admin'), async (req, res) => {
    try {
        await Usuario.destroy({ where: { id: req.params.id } });
        res.redirect('/usuarios');
    } catch (err) {
        console.error('Erro ao deletar usuário:', err);
        res.status(500).send('Erro ao remover usuário.');
    }
});

app.get('/usuarios/editar/:id', exigirAutenticacao, exigirPerfil('admin'), async (req, res) => {
    try {
        const usuario = await Usuario.findByPk(req.params.id);
        if (!usuario) {
            return res.status(404).send('Usuário não encontrado.');
        }
        res.render('editar-usuario', { usuario });
    } catch (err) {
        console.error('Erro ao buscar usuário para edição:', err);
        res.status(500).send('Erro ao carregar dados do usuário.');
    }
});

app.post('/usuarios/editar/:id', exigirAutenticacao, exigirPerfil('admin'), async (req, res) => {
    try {
        const { nome, login, senha, tipo, matricula } = req.body;
        const dadosAtualizacao = {
            nome,
            login: login ? login.trim() : null,
            tipo,
            matricula
        };

        if (senha && senha.trim()) {
            dadosAtualizacao.senha = await bcrypt.hash(senha.trim(), 10);
        }

        await Usuario.update(dadosAtualizacao, {
            where: { id: req.params.id }
        });

        res.redirect('/usuarios');
    } catch (err) {
        console.error('Erro ao atualizar usuário:', err);
        res.status(500).send('Erro ao salvar alterações do usuário.');
    }
});

// Painel dos Pais
app.get('/painel-pais', exigirAutenticacao, async (req, res) => {
    try {
        const estudantes = await Usuario.findAll({
            where: { tipo: 'estudante' },
            order: [['nome', 'ASC']]
        });
        res.render('painelpais', { estudantes, buscou: false, ocorrencias: [] });
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao carregar painel dos pais.');
    }
});

app.get('/painel-pais/busca', exigirAutenticacao, async (req, res) => {
    try {
        const { aluno_id } = req.query;
        const estudantes = await Usuario.findAll({
            where: { tipo: 'estudante' },
            order: [['nome', 'ASC']]
        });

        const estudanteSelecionado = await Usuario.findByPk(aluno_id);
        const ocorrencias = estudanteSelecionado
            ? await Ocorrencia.findAll({
                where: { aluno: estudanteSelecionado.nome },
                order: [['id', 'DESC']]
            })
            : [];

        res.render('painelpais', {
            estudantes,
            ocorrencias,
            buscou: true
        });
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao processar busca de ocorrências.');
    }
});

// Rotas de Ocorrências e Medidas Disciplinares
app.use('/ocorrencias', exigirAutenticacao, ocorrenciaRoutes);
app.use('/medidas', exigirAutenticacao, medidaRoutes);

async function garantirAdminPadrao() {
    const totalAdmins = await Usuario.count({ where: { tipo: 'admin' } });
    if (totalAdmins === 0) {
        const senhaPadraoHash = await bcrypt.hash('admin123', 10);
        await Usuario.create({
            nome: 'Administrador SIO',
            login: 'admin',
            senha: senhaPadraoHash,
            tipo: 'admin',
            matricula: 'ADMIN001'
        });
        console.log('Usuário admin padrão criado: login "admin" / senha "admin123"');
    }
}

const PORT = 3000;

sequelize.sync({ alter: true })
    .then(async () => {
        await garantirAdminPadrao();
        console.log('Banco de dados do SIO sincronizado com sucesso!');
        app.listen(PORT, () => {
            console.log(`SIO rodando em http://localhost:${PORT}`);
        });
    })
    .catch((err) => {
        console.error('falha no db', err);
    });