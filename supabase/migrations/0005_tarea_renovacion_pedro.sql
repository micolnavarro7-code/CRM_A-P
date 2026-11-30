-- =====================================================================
-- A&P Real Estate · CRM
-- Fase 2 · #6 — Tarea automática de renovación para Pedro.
--
-- En el Panel aparece una tarea por cada contrato (habitación alquilada o
-- reservada) que vence en 30 días o menos. Al marcarla como avisada se guarda
-- aquí el fin de contrato gestionado; si ese fin cambia (renovación), la tarea
-- vuelve a salir automáticamente.
-- =====================================================================

alter table rooms add column if not exists renewal_done_for date;
