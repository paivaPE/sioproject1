const { Op } = require('sequelize');
const Ocorrencia = require('../models/Ocorrencia');

module.exports = {

    async listar(req, res) {
        try {
            const { busca = '', turma = '', tipo = '' } = req.query;
            const where = {};

            if (busca.trim()) {
                where.aluno = { [Op.like]: `%${busca.trim()}%` };
            }
            if (turma.trim()) {
                where.turma = turma.trim();
            }
            if (tipo.trim()) {
                where.tipo_infracao = tipo.trim();
            }

            const ocorrencias = await Ocorrencia.findAll({
                where,
                order: [['id', 'DESC']]
            });

            res.render('ocorrencias/index', {
                ocorrencias,
                busca,
                turma,
                tipo
            });
        } catch (erro) {
            console.error('Erro ao listar ocorrências:', erro);
            res.status(500).send('Erro ao listar ocorrências.');
        }
    },

    nova(req, res) {
        res.render('ocorrencias/nova');
    },

    async salvar(req, res) {
        try {
            await Ocorrencia.create({
                aluno: req.body.aluno,
                turma: req.body.turma,
                data_ocorrencia: req.body.data_ocorrencia,
                tipo_infracao: req.body.tipo_infracao,
                nivel: req.body.nivel,
                descricao: req.body.descricao
            });

            res.redirect('/ocorrencias');
        } catch (erro) {
            console.error('ERRO AO SALVAR:', erro);
            res.status(500).send(erro.message);
        }
    },

    async ver(req, res) {
        try {
            const ocorrencia = await Ocorrencia.findByPk(req.params.id);
            if (!ocorrencia) {
                return res.status(404).send('Ocorrência não encontrada.');
            }
            res.render('ocorrencias/ver', { ocorrencia });
        } catch (erro) {
            console.error('Erro ao buscar ocorrência:', erro);
            res.status(500).send('Erro ao carregar ocorrência.');
        }
    },

    async editar(req, res) {
        try {
            const ocorrencia = await Ocorrencia.findByPk(req.params.id);
            if (!ocorrencia) {
                return res.status(404).send('Ocorrência não encontrada.');
            }
            res.render('ocorrencias/editar', { ocorrencia });
        } catch (erro) {
            console.error('Erro ao editar ocorrência:', erro);
            res.status(500).send('Erro ao carregar ocorrência para edição.');
        }
    },

    async atualizar(req, res) {
        try {
            await Ocorrencia.update({
                aluno: req.body.aluno,
                turma: req.body.turma,
                data_ocorrencia: req.body.data_ocorrencia,
                tipo_infracao: req.body.tipo_infracao,
                nivel: req.body.nivel,
                descricao: req.body.descricao
            }, {
                where: { id: req.params.id }
            });

            res.redirect('/ocorrencias');
        } catch (erro) {
            console.error('Erro ao atualizar ocorrência:', erro);
            res.status(500).send('Erro ao atualizar ocorrência.');
        }
    },

    async excluir(req, res) {
        try {
            await Ocorrencia.destroy({
                where: { id: req.params.id }
            });

            res.redirect('/ocorrencias');
        } catch (erro) {
            console.error('Erro ao excluir ocorrência:', erro);
            res.status(500).send('Erro ao excluir ocorrência.');
        }
    }

};