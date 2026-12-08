--
-- PostgreSQL database dump
--

\restrict 2wgN1h9RfnwkRDgay6NLmmklzVefJ4HEsgVUE8XdUwrhDIDUFtjFPgOMsOpuUib

-- Dumped from database version 16.16
-- Dumped by pg_dump version 16.16

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public.student DROP CONSTRAINT IF EXISTS student_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.student DROP CONSTRAINT IF EXISTS student_mentor_id_fkey;
ALTER TABLE IF EXISTS ONLY public.student DROP CONSTRAINT IF EXISTS student_dept_id_fkey;
ALTER TABLE IF EXISTS ONLY public.student DROP CONSTRAINT IF EXISTS student_clg_id_fkey;
ALTER TABLE IF EXISTS ONLY public.mentor DROP CONSTRAINT IF EXISTS mentor_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.internships DROP CONSTRAINT IF EXISTS internships_stu_id_fkey;
ALTER TABLE IF EXISTS ONLY public.internships DROP CONSTRAINT IF EXISTS internships_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.food_tokens DROP CONSTRAINT IF EXISTS food_tokens_student_id_fkey;
ALTER TABLE IF EXISTS ONLY public.food_tokens DROP CONSTRAINT IF EXISTS food_tokens_issued_by_id_fkey;
ALTER TABLE IF EXISTS ONLY public.daily_food_lists DROP CONSTRAINT IF EXISTS daily_food_lists_created_by_id_fkey;
ALTER TABLE IF EXISTS ONLY public.daily_food_eligibilities DROP CONSTRAINT IF EXISTS daily_food_eligibilities_student_id_fkey;
ALTER TABLE IF EXISTS ONLY public.daily_food_eligibilities DROP CONSTRAINT IF EXISTS daily_food_eligibilities_date_fkey;
ALTER TABLE IF EXISTS ONLY public.attendance DROP CONSTRAINT IF EXISTS attendance_student_id_fkey;
DROP INDEX IF EXISTS public.users_email_key;
DROP INDEX IF EXISTS public.unique_student_date;
DROP INDEX IF EXISTS public.student_user_id_key;
DROP INDEX IF EXISTS public.student_reg_no_key;
DROP INDEX IF EXISTS public.student_mentor_id_idx;
DROP INDEX IF EXISTS public.mentor_user_id_key;
DROP INDEX IF EXISTS public.mentor_email_key;
DROP INDEX IF EXISTS public.food_tokens_token_number_key;
DROP INDEX IF EXISTS public.food_tokens_student_id_idx;
DROP INDEX IF EXISTS public.food_tokens_issued_at_idx;
DROP INDEX IF EXISTS public.food_tokens_date_student_id_session_key;
DROP INDEX IF EXISTS public.food_tokens_date_session_idx;
DROP INDEX IF EXISTS public.food_tokens_date_idx;
DROP INDEX IF EXISTS public.food_members_status_idx;
DROP INDEX IF EXISTS public.food_members_email_key;
DROP INDEX IF EXISTS public.food_members_department_idx;
DROP INDEX IF EXISTS public.food_members_category_idx;
DROP INDEX IF EXISTS public.departments_dept_name_key;
DROP INDEX IF EXISTS public.daily_food_eligibilities_student_id_idx;
DROP INDEX IF EXISTS public.daily_food_eligibilities_date_student_id_key;
DROP INDEX IF EXISTS public.daily_food_eligibilities_date_status_idx;
DROP INDEX IF EXISTS public.daily_food_eligibilities_date_idx;
DROP INDEX IF EXISTS public.colleges_college_name_key;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS users_pkey;
ALTER TABLE IF EXISTS ONLY public.student DROP CONSTRAINT IF EXISTS student_pkey;
ALTER TABLE IF EXISTS ONLY public.project DROP CONSTRAINT IF EXISTS project_pkey;
ALTER TABLE IF EXISTS ONLY public.mentor DROP CONSTRAINT IF EXISTS mentor_pkey;
ALTER TABLE IF EXISTS ONLY public.internships DROP CONSTRAINT IF EXISTS internships_pkey;
ALTER TABLE IF EXISTS ONLY public.food_tokens DROP CONSTRAINT IF EXISTS food_tokens_pkey;
ALTER TABLE IF EXISTS ONLY public.food_members DROP CONSTRAINT IF EXISTS food_members_pkey;
ALTER TABLE IF EXISTS ONLY public.departments DROP CONSTRAINT IF EXISTS departments_pkey;
ALTER TABLE IF EXISTS ONLY public.daily_food_lists DROP CONSTRAINT IF EXISTS daily_food_lists_pkey;
ALTER TABLE IF EXISTS ONLY public.daily_food_eligibilities DROP CONSTRAINT IF EXISTS daily_food_eligibilities_pkey;
ALTER TABLE IF EXISTS ONLY public.colleges DROP CONSTRAINT IF EXISTS colleges_pkey;
ALTER TABLE IF EXISTS ONLY public.attendance DROP CONSTRAINT IF EXISTS attendance_pkey;
DROP TABLE IF EXISTS public.users;
DROP TABLE IF EXISTS public.student;
DROP TABLE IF EXISTS public.project;
DROP TABLE IF EXISTS public.mentor;
DROP TABLE IF EXISTS public.internships;
DROP TABLE IF EXISTS public.food_tokens;
DROP TABLE IF EXISTS public.food_members;
DROP TABLE IF EXISTS public.departments;
DROP TABLE IF EXISTS public.daily_food_lists;
DROP TABLE IF EXISTS public.daily_food_eligibilities;
DROP TABLE IF EXISTS public.colleges;
DROP TABLE IF EXISTS public.attendance;
DROP TYPE IF EXISTS public."StudentStatus";
DROP TYPE IF EXISTS public."ProjectStatus";
DROP TYPE IF EXISTS public."InternshipStatus";
--
-- Name: InternshipStatus; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public."InternshipStatus" AS ENUM (
    'VPENDING',
    'ONGOING',
    'COMPELETED'
);


ALTER TYPE public."InternshipStatus" OWNER TO postgres;

--
-- Name: ProjectStatus; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public."ProjectStatus" AS ENUM (
    'ONGOING',
    'COMPELETED'
);


ALTER TYPE public."ProjectStatus" OWNER TO postgres;

--
-- Name: StudentStatus; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public."StudentStatus" AS ENUM (
    'ACTIVE',
    'INACTIVE'
);


ALTER TYPE public."StudentStatus" OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: attendance; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.attendance (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    student_id uuid NOT NULL,
    date date NOT NULL,
    status boolean DEFAULT true NOT NULL,
    check_in timestamp(6) with time zone,
    check_out timestamp(6) with time zone,
    is_night_stay boolean DEFAULT false NOT NULL,
    is_half_day boolean DEFAULT false NOT NULL
);


ALTER TABLE public.attendance OWNER TO postgres;

--
-- Name: colleges; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.colleges (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    college_name character varying(255) NOT NULL
);


ALTER TABLE public.colleges OWNER TO postgres;

--
-- Name: daily_food_eligibilities; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.daily_food_eligibilities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    date character varying(10) NOT NULL,
    student_id character varying(64) NOT NULL,
    added_by character varying(255) DEFAULT 'Staff'::character varying NOT NULL,
    status character varying(20) DEFAULT 'Eligible'::character varying NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.daily_food_eligibilities OWNER TO postgres;

--
-- Name: daily_food_lists; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.daily_food_lists (
    date character varying(10) NOT NULL,
    status character varying(20) DEFAULT 'Draft'::character varying NOT NULL,
    finalized_by character varying(255),
    finalized_at timestamp(6) with time zone,
    created_by_id uuid NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.daily_food_lists OWNER TO postgres;

--
-- Name: departments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.departments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    dept_name character varying(255) NOT NULL
);


ALTER TABLE public.departments OWNER TO postgres;

--
-- Name: food_members; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.food_members (
    id character varying(64) NOT NULL,
    name character varying(255) NOT NULL,
    category character varying(20) DEFAULT 'Student'::character varying NOT NULL,
    startup_name character varying(255),
    department character varying(255) NOT NULL,
    course_type character varying(20) DEFAULT 'Bachelor'::character varying NOT NULL,
    year integer DEFAULT 1 NOT NULL,
    email character varying(255),
    phone character varying(50),
    status character varying(20) DEFAULT 'Active'::character varying NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.food_members OWNER TO postgres;

--
-- Name: food_tokens; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.food_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    token_number character varying(40) NOT NULL,
    date character varying(10) NOT NULL,
    student_id character varying(64) NOT NULL,
    session character varying(20) DEFAULT 'LUNCH'::character varying NOT NULL,
    status character varying(20) DEFAULT 'Generated'::character varying NOT NULL,
    issued_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    issued_by_id uuid NOT NULL
);


ALTER TABLE public.food_tokens OWNER TO postgres;

--
-- Name: internships; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.internships (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    project_id uuid,
    stu_id uuid NOT NULL,
    stipend boolean DEFAULT false NOT NULL,
    start_date timestamp(6) with time zone,
    end_date timestamp(6) with time zone,
    ofr_ltr_url text,
    od_ltr_url text,
    comp_cert_url text,
    project_doc_url text,
    status public."InternshipStatus" DEFAULT 'VPENDING'::public."InternshipStatus" NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.internships OWNER TO postgres;

--
-- Name: mentor; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.mentor (
    mid character varying(255) DEFAULT (gen_random_uuid())::text NOT NULL,
    user_id uuid,
    name character varying(255) NOT NULL,
    email character varying(255) NOT NULL,
    phone character varying(50)
);


ALTER TABLE public.mentor OWNER TO postgres;

--
-- Name: project; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.project (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    des text,
    status public."ProjectStatus" DEFAULT 'ONGOING'::public."ProjectStatus" NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.project OWNER TO postgres;

--
-- Name: student; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.student (
    sid character varying(255) DEFAULT (gen_random_uuid())::text NOT NULL,
    user_id uuid NOT NULL,
    name character varying(255) NOT NULL,
    reg_no character varying(255) NOT NULL,
    id_no character varying(255),
    passout_year integer,
    dept_id uuid,
    clg_id uuid,
    mentor_id character varying(255),
    phone character varying(50),
    status public."StudentStatus" DEFAULT 'ACTIVE'::public."StudentStatus" NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.student OWNER TO postgres;

--
-- Name: users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email character varying(255) NOT NULL,
    password_hash character varying(255) NOT NULL,
    role character varying(50) DEFAULT 'STUDENT'::character varying NOT NULL,
    is_first_login boolean DEFAULT true NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.users OWNER TO postgres;

--
-- Data for Name: attendance; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.attendance (id, student_id, date, status, check_in, check_out, is_night_stay, is_half_day) FROM stdin;
e99deb70-62ce-4e27-b02e-410f88c443d0	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-19	t	\N	\N	f	f
a0da590f-dfdb-4af5-8443-59500767d8a4	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-18	t	\N	\N	f	f
5bc471be-0b44-4c09-bf05-bda89fddb419	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-17	t	\N	\N	f	f
1fc00913-f2de-4dd2-982a-6b244ba91f0e	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-14	t	\N	\N	f	f
bc6e6135-051e-4205-bafc-a7f660b582a7	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-13	t	\N	\N	f	f
b0c3d3a6-091b-4810-a21d-40b6efd10980	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-12	t	\N	\N	f	f
49a209cd-466c-42cf-8161-6a41dd929928	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-11	t	\N	\N	f	f
a57ec5e2-a2a0-4023-9de4-fdae13993f85	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-10	t	\N	\N	f	f
a2950787-68bf-4320-ab1d-7d24d6057e27	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-07	t	\N	\N	f	f
09e7f960-206c-403a-bf8b-bb15302443ea	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-06	t	\N	\N	f	f
6e4d7723-27c6-44ae-8886-98214cf45909	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-05	f	\N	\N	f	f
0ec31698-9dea-4d3b-9f7c-261a0d0c1fb9	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-04	t	\N	\N	f	f
e42bda08-be2c-4c03-ae09-0c799ccc974c	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-08-03	t	\N	\N	f	f
4fae4bca-c136-446e-9def-3c00e47ca207	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-07-31	t	\N	\N	f	f
06368338-cb81-4454-b7ab-b6dc6c4d338f	60417a39-60f5-4c0d-ac5c-c988551867e4	2026-07-30	t	\N	\N	f	f
b6b9a7c4-3d9e-410a-a53b-d2f5b930e581	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-19	t	\N	\N	f	f
fd647bb9-5b7f-4a75-82aa-f3e5b1a59b59	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-18	t	\N	\N	f	f
58bea4b5-aff1-4384-b09d-7831aa3c4de7	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-17	t	\N	\N	f	f
c51297e2-db01-4e21-9786-5df3327bc914	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-14	t	\N	\N	f	f
865a51e1-26c3-46ff-b812-3a2da7568097	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-13	t	\N	\N	f	f
e726bed9-7660-41c1-b9af-934081643193	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-12	t	\N	\N	f	f
ff62bb77-364c-4c2a-94d1-af39794d867e	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-11	t	\N	\N	f	f
d82d62db-3a14-42c5-97e9-3710e466e5c6	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-10	t	\N	\N	f	f
4f51b0ab-a54b-4e9a-9337-12ea84ee855e	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-07	t	\N	\N	f	f
f0be3141-5e10-4f37-b314-8beca3bb7580	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-06	t	\N	\N	f	f
f97b2613-b438-4ec4-9963-3bc0784d744e	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-05	f	\N	\N	f	f
963eb754-9b23-4ba9-bb5e-b5e038f22759	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-04	t	\N	\N	f	f
9d7d2540-ed75-4747-b721-b078618a0220	1d694616-cfb6-49ce-9a17-0026308adf10	2026-08-03	t	\N	\N	f	f
af7a5063-184d-4f1c-aa2a-6dcbe6ceacf1	1d694616-cfb6-49ce-9a17-0026308adf10	2026-07-31	t	\N	\N	f	f
ae822f28-94c5-4f00-ba16-302480a3e901	1d694616-cfb6-49ce-9a17-0026308adf10	2026-07-30	t	\N	\N	f	f
70166898-fd99-4c39-aae6-cb0b6a092140	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-19	t	\N	\N	f	f
df698536-0fee-4720-a3c4-12619d1d4c49	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-18	t	\N	\N	f	f
96c259e4-8355-4c78-b725-5f5d5f0a5e51	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-17	t	\N	\N	f	f
2d47bc08-dfdd-477b-b887-3c386a2268fd	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-14	t	\N	\N	f	f
e74a9c71-cd88-413a-9edd-5d0afae1da4b	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-13	t	\N	\N	f	f
db94d00f-4e88-4cd0-8a8e-bc4720cb7769	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-12	t	\N	\N	f	f
e0f863a7-befa-4ea0-b06f-5459587ad718	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-11	t	\N	\N	f	f
6ea3cd44-581f-4a2d-900c-dbdb0875bfb0	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-10	t	\N	\N	f	f
5b051727-3a08-44cf-b000-e2834a7a49a3	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-07	t	\N	\N	f	f
ef88de6f-5e9c-4c01-abec-a6759a2d47e9	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-06	t	\N	\N	f	f
cdb9ebf5-938b-4499-aa4a-4093667ac1d8	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-05	f	\N	\N	f	f
10d45271-fb56-4afb-a5e1-bc720fbd4dad	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-04	t	\N	\N	f	f
ab1a3565-0718-4efb-85f1-32d7747445bd	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-08-03	t	\N	\N	f	f
8dcf26ed-fd2d-455e-a8d3-51ceb7cf73f7	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-07-31	t	\N	\N	f	f
cdf0f8c3-d22a-4b96-987d-9445640224f5	ecf364bb-422a-4473-bf38-3ea9539d3f96	2026-07-30	t	\N	\N	f	f
8f7b4eec-04c6-4879-911a-1f1b49dbb92b	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-19	t	\N	\N	f	f
7bdab8aa-71c6-4856-bee8-3918bf3e5213	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-18	t	\N	\N	f	f
aa2a3365-38fa-4ca8-9c9c-e40364c3ae8f	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-17	t	\N	\N	f	f
8fa96ef9-f8cc-49c5-8e67-cc67b1137add	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-14	t	\N	\N	f	f
d782f2d9-fca8-47d7-838a-d6d7ff130d9a	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-13	t	\N	\N	f	f
513c933e-8f3a-4bac-8a63-55f560378ad4	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-12	t	\N	\N	f	f
33171ec4-9f4a-4d6e-87bb-ba8df3c80c0a	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-11	t	\N	\N	f	f
42d7d753-e3d1-4ae6-909d-7971fcc078d7	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-10	t	\N	\N	f	f
eeadc7a3-2a7f-42ea-97b1-8c2a803ce0c0	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-07	t	\N	\N	f	f
1223377a-b238-4be9-8540-7e88d3172094	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-06	t	\N	\N	f	f
2697f314-b141-49e6-a4ee-efbac96f8056	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-05	f	\N	\N	f	f
3f7d8fc1-4602-47c5-afa9-ea05035a9294	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-04	t	\N	\N	f	f
52d95c1a-b555-415d-b91d-921c0894fb18	23a776b2-105f-44c2-91a1-de0628b7c252	2026-08-03	t	\N	\N	f	f
c92970b2-dc88-4def-99ca-569195856545	23a776b2-105f-44c2-91a1-de0628b7c252	2026-07-31	t	\N	\N	f	f
b0f466d0-1b6c-4893-bf63-0f6a89c19ad3	23a776b2-105f-44c2-91a1-de0628b7c252	2026-07-30	t	\N	\N	f	f
2d69be15-8d4b-491e-b232-615cdeb0216c	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-19	t	\N	\N	f	f
b8091136-033c-4fda-9881-926e23fb05ae	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-18	t	\N	\N	f	f
d73770c4-3250-461a-bb49-d889cb8e3790	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-17	t	\N	\N	f	f
ade0b619-fe15-4df7-972f-0ad1e1a3063a	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-14	t	\N	\N	f	f
dfe10a99-b1da-4222-b700-a452c31b372f	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-13	t	\N	\N	f	f
86592f01-f7ce-4c3f-af75-c2c3e08bc1f2	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-12	t	\N	\N	f	f
74b4a4d9-d9e7-4485-8219-0de48845ad71	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-11	t	\N	\N	f	f
8503b183-7968-4233-beae-f67bc0fb6def	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-10	t	\N	\N	f	f
3bbc60e1-8438-458f-8020-4a7417e8634c	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-07	t	\N	\N	f	f
742c4186-1e33-4917-a6dc-6548f4d0de7b	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-06	t	\N	\N	f	f
b6706ff1-adbb-4e22-87de-01858dfb0fe2	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-05	f	\N	\N	f	f
fd92cf46-812d-4c45-911d-c4cab2e56ae5	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-04	t	\N	\N	f	f
66a2237f-726e-45ee-9bbd-e2099f152e21	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-08-03	t	\N	\N	f	f
7c17505b-122f-4d7b-b2eb-b93c60fada8f	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-07-31	t	\N	\N	f	f
ee3caf05-1b71-4b87-b8d1-023680535f16	b9781ff1-d0e5-4121-8928-23a69248a55c	2026-07-30	t	\N	\N	f	f
70cdb7e0-c707-49e0-acfd-bc8da230715f	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-19	t	\N	\N	f	f
eec08898-d54d-4006-b355-5087832431c3	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-18	t	\N	\N	f	f
99a04fc9-cfff-48e7-b7b4-63bf1cdd145e	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-17	t	\N	\N	f	f
9b2365d7-d096-45c5-a90c-bc91cd2ce095	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-14	t	\N	\N	f	f
1c1c2a62-7835-437e-b5ae-c2a1569033cd	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-13	t	\N	\N	f	f
890cb66e-fd4a-4088-b97f-c0dd9e4eb591	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-12	t	\N	\N	f	f
2d0d709d-c3fe-4aac-b77b-3839728b4b02	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-11	t	\N	\N	f	f
40baed87-8daa-4737-9a68-17cb8be050fa	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-10	t	\N	\N	f	f
edfe9ddb-b5ce-4987-948b-ec633786c782	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-07	t	\N	\N	f	f
c3e75236-b7ba-4cf0-8789-269b8fa3b10e	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-06	t	\N	\N	f	f
e4e3337f-087e-46a9-a2c8-3686a8aff748	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-05	f	\N	\N	f	f
e766cf20-abce-456b-8bf9-2448a7c7ed99	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-04	t	\N	\N	f	f
264f1955-e32b-465d-bb8e-961e668d70b0	0e628ee0-8c76-43e1-be21-bd930a987233	2026-08-03	t	\N	\N	f	f
5de8b445-13cc-4343-aae2-51be764c367e	0e628ee0-8c76-43e1-be21-bd930a987233	2026-07-31	t	\N	\N	f	f
b13f0d0e-90ff-419f-825b-76b4799efc36	0e628ee0-8c76-43e1-be21-bd930a987233	2026-07-30	t	\N	\N	f	f
06143a5d-7a82-449b-a54a-e051d663f12b	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-19	t	\N	\N	f	f
d91d8afb-3fe9-4d94-a77c-f4a1621ad0c9	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-18	t	\N	\N	f	f
76bccf25-811e-47bf-b122-5e0482ec0ff3	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-17	t	\N	\N	f	f
fb6a26d6-e79a-481e-9970-ad03d9592206	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-14	t	\N	\N	f	f
c08b033a-eccb-4e7d-b696-e9f5291ff649	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-13	t	\N	\N	f	f
53fe8f1c-fbc3-43de-8d55-d78048b9c0d0	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-12	t	\N	\N	f	f
78d9cbc4-40c1-4f05-86ce-8f9ce8d1c017	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-11	t	\N	\N	f	f
38868c04-eb80-49a7-ba68-d19257472aa1	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-10	t	\N	\N	f	f
7037541d-170b-49a2-bde8-3c32e005da36	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-07	t	\N	\N	f	f
b9cca674-aa14-443d-86e0-c6dae9e2da10	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-06	t	\N	\N	f	f
9e2436de-92f5-4c74-a9b5-ebb236663aee	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-05	f	\N	\N	f	f
d809a21f-dd9e-47d1-8c24-ec52becf21e2	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-04	t	\N	\N	f	f
2e8c3b55-f847-4684-9426-bfd5bf2215aa	13a0e726-229c-4dc8-a340-09776cc59557	2026-08-03	t	\N	\N	f	f
f0ba6f8b-7109-498f-a8d8-f5a510f1679f	13a0e726-229c-4dc8-a340-09776cc59557	2026-07-31	t	\N	\N	f	f
5e07b007-3e6c-4cff-b1c2-92a161e825d3	13a0e726-229c-4dc8-a340-09776cc59557	2026-07-30	t	\N	\N	f	f
541c1ddc-b468-4dbe-988f-6d007e728040	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-06-05	t	\N	\N	f	f
d11ce4d4-5ef2-446d-9d40-0c42b9940533	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-06-04	t	\N	\N	f	f
1c4d84ce-a644-4300-a235-da43d6342059	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-06-03	t	\N	\N	f	f
4013f45b-4b78-4f63-a518-679d0d699016	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-06-02	t	\N	\N	f	f
e9df5275-05a1-42ae-a90b-7b5d7e519e18	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-06-01	t	\N	\N	f	f
2100187e-5a77-41cb-ab16-ab6b5814238b	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-05-29	t	\N	\N	f	f
69a7511b-15d1-49dc-bf1c-4c3db0f61575	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-05-28	t	\N	\N	f	f
9ab708ff-d1cc-4156-809e-3286e55f08a3	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-05-27	t	\N	\N	f	f
295bcd80-5aad-4b44-965b-e6b21bfb64fc	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-05-26	t	\N	\N	f	f
8dcf6dd6-6d9e-4cb6-be45-e18a108c49df	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-05-25	t	\N	\N	f	f
692a9d35-eb21-4b07-9bfd-64dd68271bbc	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-05-22	f	\N	\N	f	f
a84d3183-d2ac-4f20-b360-09660510187b	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-05-21	t	\N	\N	f	f
2f554c5d-f6d9-44d9-b464-46cd63a8ae5f	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-05-20	t	\N	\N	f	f
1dc9967a-a332-4994-9063-79625d7dc0ac	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-05-19	t	\N	\N	f	f
6f179dbb-20d5-476b-86d0-ef23f4cf52c8	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	2026-05-18	t	\N	\N	f	f
dcf16c4b-9da8-48b4-afa0-535ac1c84df5	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-19	t	\N	\N	f	f
d21fc422-f582-40f8-be81-4fadb622bfba	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-18	t	\N	\N	f	f
a80aae4a-91e4-47fd-ae71-f47b175d9756	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-17	t	\N	\N	f	f
f0c42e75-e3c5-4f09-8d1e-668bcc680a72	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-14	t	\N	\N	f	f
b0093226-d717-4c73-a051-57d2b451a701	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-13	t	\N	\N	f	f
e55a707c-47cb-4e37-808b-c3797295ff34	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-12	t	\N	\N	f	f
ac055b66-33fc-4ba2-9b05-1e880c816a66	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-11	t	\N	\N	f	f
20ae332c-fa38-40eb-b112-5a9d7aef7c26	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-10	t	\N	\N	f	f
533a680e-e4e9-445a-9c2c-2c356db6762c	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-07	t	\N	\N	f	f
057e094e-0d59-47bf-8a00-aa9ea982a563	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-06	t	\N	\N	f	f
4abee97e-33b1-43d5-a141-dccbe7602164	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-05	f	\N	\N	f	f
4a759048-62b7-425d-84f8-87022ffe50d6	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-04	t	\N	\N	f	f
150443e7-c533-44b7-80cb-5a53221cf713	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-08-03	t	\N	\N	f	f
a3700ae4-4a10-4d0c-8d9c-c00fa2183a7a	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-07-31	t	\N	\N	f	f
0f053640-8154-4b16-b63d-31a59e52299d	38b2c637-4cb1-47be-b174-edcb3b6580ff	2026-07-30	t	\N	\N	f	f
367a058e-0cdd-4ec0-ad0c-85be43fd7476	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-19	t	\N	\N	f	f
f9545283-eaec-46fe-ba5f-95b8b5233dc2	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-18	t	\N	\N	f	f
e0f4ac1f-c31c-46e2-8dbe-07a82a6eea50	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-17	t	\N	\N	f	f
0b585990-9698-4332-9353-82f8ef315835	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-14	t	\N	\N	f	f
3ef141c2-4b87-48fe-9d0e-044bbe41ff02	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-13	t	\N	\N	f	f
0f86e0ba-11ec-4e06-b149-ffbcbe0c4128	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-12	t	\N	\N	f	f
5063e39d-d777-4694-b6d4-90193f4ffb0c	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-11	t	\N	\N	f	f
036bf58c-ca50-492e-9b6c-a372ff72943c	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-10	t	\N	\N	f	f
9d0b17d1-4195-4f9f-a8d4-9034786ba3e1	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-07	t	\N	\N	f	f
4192d3e6-2864-4efd-b08a-56635cdaf26f	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-06	t	\N	\N	f	f
81c5641f-e732-45cf-a1a2-00e32613e3c3	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-05	f	\N	\N	f	f
e487d4de-2e7b-420e-9ffc-c75ca3a222b1	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-04	t	\N	\N	f	f
808443a1-2087-4541-9372-bf39721bbf77	0264f6b8-d44d-4729-aa32-936a6259e863	2026-08-03	t	\N	\N	f	f
aa73c383-216e-4759-9bb4-7e73f0650e8b	0264f6b8-d44d-4729-aa32-936a6259e863	2026-07-31	t	\N	\N	f	f
64f5fca2-ae60-4eed-a95c-06382daf92d3	0264f6b8-d44d-4729-aa32-936a6259e863	2026-07-30	t	\N	\N	f	f
\.


--
-- Data for Name: colleges; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.colleges (id, college_name) FROM stdin;
c1111111-1111-1111-1111-111111111111	Sri Sairam Institute of Technology
c2222222-2222-2222-2222-222222222222	Sri Sairam Engineering College
\.


--
-- Data for Name: daily_food_eligibilities; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.daily_food_eligibilities (id, date, student_id, added_by, status, created_at) FROM stdin;
\.


--
-- Data for Name: daily_food_lists; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.daily_food_lists (date, status, finalized_by, finalized_at, created_by_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: departments; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.departments (id, dept_name) FROM stdin;
d1111111-1111-1111-1111-111111111111	Computer Science & Engineering
d2222222-2222-2222-2222-222222222222	Electronics & Communication Engineering
d3333333-3333-3333-3333-333333333333	Information Technology
d4444444-4444-4444-4444-444444444444	Artificial Intelligence & Data Science
\.


--
-- Data for Name: food_members; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.food_members (id, name, category, startup_name, department, course_type, year, email, phone, status, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: food_tokens; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.food_tokens (id, token_number, date, student_id, session, status, issued_at, issued_by_id) FROM stdin;
\.


--
-- Data for Name: internships; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.internships (id, project_id, stu_id, stipend, start_date, end_date, ofr_ltr_url, od_ltr_url, comp_cert_url, project_doc_url, status, created_at) FROM stdin;
fc859c99-69f0-4f84-8ae8-aca33ad66995	decbd4e0-eb02-4329-9477-ec5ca70d808e	60417a39-60f5-4c0d-ac5c-c988551867e4	t	2026-07-01 00:00:00+00	2026-12-15 00:00:00+00	\N	\N	\N	\N	ONGOING	2026-11-28 06:47:08.455+00
e8aa6bec-4a26-4cf4-8762-3ebf3764bb12	e4fd4b7c-ecc7-43a8-89a7-1a9a216d239f	1d694616-cfb6-49ce-9a17-0026308adf10	f	2026-06-15 00:00:00+00	2026-11-30 00:00:00+00	\N	\N	\N	\N	ONGOING	2026-11-28 06:47:08.757+00
9ccf1dd4-138b-4bd7-8dd9-f3f4f165365a	2556edec-f1f1-459d-a41a-8cd0a2665130	ecf364bb-422a-4473-bf38-3ea9539d3f96	t	2026-06-15 00:00:00+00	2026-11-30 00:00:00+00	\N	\N	\N	\N	ONGOING	2026-11-28 06:47:08.971+00
b8a04c56-329f-4f9b-b373-cfdf4f42241c	decbd4e0-eb02-4329-9477-ec5ca70d808e	23a776b2-105f-44c2-91a1-de0628b7c252	t	2026-05-20 00:00:00+00	2026-10-31 00:00:00+00	\N	\N	\N	\N	ONGOING	2026-11-28 06:47:09.199+00
85c46715-6a39-4354-92af-9b5f919fbb86	e4fd4b7c-ecc7-43a8-89a7-1a9a216d239f	b9781ff1-d0e5-4121-8928-23a69248a55c	f	2026-07-10 00:00:00+00	2026-12-31 00:00:00+00	\N	\N	\N	\N	ONGOING	2026-11-28 06:47:09.428+00
f291ff82-5339-4b2e-80b9-3b438baf161f	2556edec-f1f1-459d-a41a-8cd0a2665130	0e628ee0-8c76-43e1-be21-bd930a987233	t	2026-04-10 00:00:00+00	2026-09-30 00:00:00+00	\N	\N	\N	\N	ONGOING	2026-11-28 06:47:09.645+00
3932c373-a146-437d-9bf9-889504810f96	2556edec-f1f1-459d-a41a-8cd0a2665130	13a0e726-229c-4dc8-a340-09776cc59557	f	2026-06-20 00:00:00+00	2026-11-30 00:00:00+00	\N	\N	\N	\N	ONGOING	2026-11-28 06:47:09.849+00
ee4c9f7f-7fc3-4007-be2b-14685df122f2	decbd4e0-eb02-4329-9477-ec5ca70d808e	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	t	2026-01-05 00:00:00+00	2026-06-05 00:00:00+00	\N	\N	\N	\N	COMPELETED	2026-11-28 06:47:10.042+00
bfda9c17-27f7-46bf-8ec1-763d06cacb2e	2556edec-f1f1-459d-a41a-8cd0a2665130	38b2c637-4cb1-47be-b174-edcb3b6580ff	f	2026-07-10 00:00:00+00	2026-12-31 00:00:00+00	\N	\N	\N	\N	ONGOING	2026-11-28 06:47:10.25+00
f7b6ebc5-dabd-4c74-a922-14c09b815c6e	e4fd4b7c-ecc7-43a8-89a7-1a9a216d239f	0264f6b8-d44d-4729-aa32-936a6259e863	t	2026-06-25 00:00:00+00	2026-12-20 00:00:00+00	\N	\N	\N	\N	ONGOING	2026-11-28 06:47:10.455+00
\.


--
-- Data for Name: mentor; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.mentor (mid, user_id, name, email, phone) FROM stdin;
m1111111-1111-1111-1111-111111111111	c1a11111-1111-1111-1111-111111111111	Dr. Ramesh K	mentor@stic.edu.in	9876543210
\.


--
-- Data for Name: project; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.project (id, name, des, status, created_at) FROM stdin;
decbd4e0-eb02-4329-9477-ec5ca70d808e	AI Smart Campus System	Developing an automated campus management and monitoring solution.	ONGOING	2026-11-28 06:47:08.299+00
e4fd4b7c-ecc7-43a8-89a7-1a9a216d239f	Student Wellness Tracker	Building a student wellbeing and activity tracking platform.	ONGOING	2026-11-28 06:47:08.308+00
2556edec-f1f1-459d-a41a-8cd0a2665130	Green Energy Dashboard	Visualising campus energy use and sustainability metrics.	ONGOING	2026-11-28 06:47:08.314+00
\.


--
-- Data for Name: student; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.student (sid, user_id, name, reg_no, id_no, passout_year, dept_id, clg_id, mentor_id, phone, status, created_at) FROM stdin;
0718e7d1-a530-4c20-8d3d-af925a6d5843	23a776b2-105f-44c2-91a1-de0628b7c252	Meena Priya	SEC24AD009	SEC24AD009	\N	d4444444-4444-4444-4444-444444444444	c1111111-1111-1111-1111-111111111111	\N	9567890123	ACTIVE	2026-11-28 06:47:09.189+00
789028d5-a9eb-4539-88eb-188e108b66d4	b9781ff1-d0e5-4121-8928-23a69248a55c	Pranav M	SEC24SC041	SEC24SC041	\N	d1111111-1111-1111-1111-111111111111	c2222222-2222-2222-2222-222222222222	\N	9345678901	ACTIVE	2026-11-28 06:47:09.42+00
ba591ea8-6177-42eb-b8da-6ebb1ab702e0	0e628ee0-8c76-43e1-be21-bd930a987233	Nithya K	SEC24EC027	SEC24EC027	\N	d2222222-2222-2222-2222-222222222222	c1111111-1111-1111-1111-111111111111	\N	9234567890	ACTIVE	2026-11-28 06:47:09.637+00
cdfc9c4c-bc83-44e0-89c5-57c0abeaf060	13a0e726-229c-4dc8-a340-09776cc59557	Sanjay V	SEC24IT035	SEC24IT035	\N	d3333333-3333-3333-3333-333333333333	c2222222-2222-2222-2222-222222222222	\N	9123456780	ACTIVE	2026-11-28 06:47:09.84+00
e43d9df2-f300-4f32-a4cf-0b36edd8c418	ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	Vaishnavi P	SEC24AD018	SEC24AD018	\N	d4444444-4444-4444-4444-444444444444	c1111111-1111-1111-1111-111111111111	\N	9012345678	ACTIVE	2026-11-28 06:47:10.035+00
699bf54a-cfb5-44f1-a0af-bac1d8ba9088	38b2c637-4cb1-47be-b174-edcb3b6580ff	Hariharan G	SEC24SC052	SEC24SC052	\N	d1111111-1111-1111-1111-111111111111	c2222222-2222-2222-2222-222222222222	\N	9988776655	ACTIVE	2026-11-28 06:47:10.239+00
065dfef6-ca58-4473-b774-4110cb3d36b8	0264f6b8-d44d-4729-aa32-936a6259e863	Keerthana S	SEC24EC039	SEC24EC039	\N	d2222222-2222-2222-2222-222222222222	c1111111-1111-1111-1111-111111111111	\N	9898989898	ACTIVE	2026-11-28 06:47:10.445+00
4c10f85a-548a-471b-bd71-89c54070d0cb	60417a39-60f5-4c0d-ac5c-c988551867e4	Aravind Swamy	SEC24SC030	SEC24SC030	\N	d1111111-1111-1111-1111-111111111111	c1111111-1111-1111-1111-111111111111	m1111111-1111-1111-1111-111111111111	9123456789	ACTIVE	2026-11-28 06:47:08.438+00
a44c8202-abab-4bd6-b1c2-6b81103f1265	1d694616-cfb6-49ce-9a17-0026308adf10	Divya R	SEC24EC014	SEC24EC014	\N	d2222222-2222-2222-2222-222222222222	c2222222-2222-2222-2222-222222222222	m1111111-1111-1111-1111-111111111111	9876543210	ACTIVE	2026-11-28 06:47:08.749+00
3806cc98-95f9-4bbf-ac03-92f62ca3e4b9	ecf364bb-422a-4473-bf38-3ea9539d3f96	Karthik S	SEC24IT022	SEC24IT022	\N	d3333333-3333-3333-3333-333333333333	c1111111-1111-1111-1111-111111111111	m1111111-1111-1111-1111-111111111111	9789012345	ACTIVE	2026-11-28 06:47:08.96+00
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.users (id, email, password_hash, role, is_first_login, created_at) FROM stdin;
bdc2bd44-7aa7-417a-a3d6-0e9962e1c338	admin@stic.edu.in	$2b$10$BLqvFMwnqXx351r9iZjN6.LKUC./etKo1hdCOZLKlJyZnQkdF5nie	ADMIN	f	2026-11-28 06:35:45.554413+00
c1a11111-1111-1111-1111-111111111111	mentor@stic.edu.in	$2b$10$bEOVP/FB6U0W23PDPaFVwuw4A.fAwGwqVfpywhL31zXHBwQ1m8eTu	MENTOR	f	2026-11-28 06:35:45.556834+00
c2a22222-2222-2222-2222-222222222222	tokens@stic.edu.in	$2b$10$fPXw7J32.YUygoj0RnuBJ.N3ABcnb/7tO5IN4SQGqi8M0nrP2cOVi	TOKEN	f	2026-11-28 06:35:45.560952+00
c3a33333-3333-3333-3333-333333333333	counter@stic.edu.in	$2b$10$ftQHH4vkirSpuAdA/XE0wezerGgXDbNUsKLsiSjCkhO4gmqczYF7q	COUNTER	f	2026-11-28 06:35:45.562531+00
60417a39-60f5-4c0d-ac5c-c988551867e4	student@stic.edu.in	$2b$10$/p.MIi/spIMzIRgHHJWWgeaGNYfmvj4OpZaIW8DQf0Xp48Bq5VcCC	STUDENT	t	2026-11-28 06:47:08.427+00
1d694616-cfb6-49ce-9a17-0026308adf10	divya.r@stic.edu.in	$2b$10$cGMUpj0xL.ZBuPZBWTgZauYFi5UlRMof0stspiSQ/s4UQgzVGRx6e	STUDENT	t	2026-11-28 06:47:08.741+00
ecf364bb-422a-4473-bf38-3ea9539d3f96	karthik.s@stic.edu.in	$2b$10$MVqQJ.YJnjZBvY/VsTOHIOXtEAbh7TlODkfe2NSirm.5lpbPNA3DK	STUDENT	t	2026-11-28 06:47:08.954+00
23a776b2-105f-44c2-91a1-de0628b7c252	meena.priya@stic.edu.in	$2b$10$EyLQxLXUuTVhHYKCmAfv..hPkFbeMXgdveH0a9P9ZBDzk8z1ZSq.e	STUDENT	t	2026-11-28 06:47:09.183+00
b9781ff1-d0e5-4121-8928-23a69248a55c	pranav.m@stic.edu.in	$2b$10$QILCy31cYQdndLuf5mAgjOlmqHQyfXtoE3.UF/Y.j8JfxIW8G.A/.	STUDENT	t	2026-11-28 06:47:09.413+00
0e628ee0-8c76-43e1-be21-bd930a987233	nithya.k@stic.edu.in	$2b$10$Yb/bXVqWQdOl1pHn9ueRHOcuhmgkuT5d/S30AQFChBkjhWdpzTxFy	STUDENT	t	2026-11-28 06:47:09.631+00
13a0e726-229c-4dc8-a340-09776cc59557	sanjay.v@stic.edu.in	$2b$10$EqhbjlMAytBi6srub1aeHO2DYUtI4WDPaLO0lRfJpkMfmrowZ7oRW	STUDENT	t	2026-11-28 06:47:09.833+00
ed9ed1bf-80c9-4134-8a60-a0ccbafb9972	vaishnavi.p@stic.edu.in	$2b$10$zu3uTR29SqiqNeZM9V8jlunwFLfTBtmujdWh3mHVZPFHzfoaqgLxS	STUDENT	t	2026-11-28 06:47:10.029+00
38b2c637-4cb1-47be-b174-edcb3b6580ff	hariharan.g@stic.edu.in	$2b$10$8HJWGQwRfzHAgVGcopQvM.KhxXsxOyQMR5nzPGvja3pjSB0wn0iFa	STUDENT	t	2026-11-28 06:47:10.231+00
0264f6b8-d44d-4729-aa32-936a6259e863	keerthana.s@stic.edu.in	$2b$10$1QxedAWim2OEawoAAdpOM.HzdxGPDbStSpG9OeWOJIwexX33gOvcy	STUDENT	t	2026-11-28 06:47:10.438+00
\.


--
-- Name: attendance attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_pkey PRIMARY KEY (id);


--
-- Name: colleges colleges_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.colleges
    ADD CONSTRAINT colleges_pkey PRIMARY KEY (id);


--
-- Name: daily_food_eligibilities daily_food_eligibilities_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.daily_food_eligibilities
    ADD CONSTRAINT daily_food_eligibilities_pkey PRIMARY KEY (id);


--
-- Name: daily_food_lists daily_food_lists_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.daily_food_lists
    ADD CONSTRAINT daily_food_lists_pkey PRIMARY KEY (date);


--
-- Name: departments departments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.departments
    ADD CONSTRAINT departments_pkey PRIMARY KEY (id);


--
-- Name: food_members food_members_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.food_members
    ADD CONSTRAINT food_members_pkey PRIMARY KEY (id);


--
-- Name: food_tokens food_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.food_tokens
    ADD CONSTRAINT food_tokens_pkey PRIMARY KEY (id);


--
-- Name: internships internships_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.internships
    ADD CONSTRAINT internships_pkey PRIMARY KEY (id);


--
-- Name: mentor mentor_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.mentor
    ADD CONSTRAINT mentor_pkey PRIMARY KEY (mid);


--
-- Name: project project_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project
    ADD CONSTRAINT project_pkey PRIMARY KEY (id);


--
-- Name: student student_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.student
    ADD CONSTRAINT student_pkey PRIMARY KEY (sid);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: colleges_college_name_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX colleges_college_name_key ON public.colleges USING btree (college_name);


--
-- Name: daily_food_eligibilities_date_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX daily_food_eligibilities_date_idx ON public.daily_food_eligibilities USING btree (date);


--
-- Name: daily_food_eligibilities_date_status_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX daily_food_eligibilities_date_status_idx ON public.daily_food_eligibilities USING btree (date, status);


--
-- Name: daily_food_eligibilities_date_student_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX daily_food_eligibilities_date_student_id_key ON public.daily_food_eligibilities USING btree (date, student_id);


--
-- Name: daily_food_eligibilities_student_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX daily_food_eligibilities_student_id_idx ON public.daily_food_eligibilities USING btree (student_id);


--
-- Name: departments_dept_name_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX departments_dept_name_key ON public.departments USING btree (dept_name);


--
-- Name: food_members_category_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX food_members_category_idx ON public.food_members USING btree (category);


--
-- Name: food_members_department_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX food_members_department_idx ON public.food_members USING btree (department);


--
-- Name: food_members_email_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX food_members_email_key ON public.food_members USING btree (email);


--
-- Name: food_members_status_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX food_members_status_idx ON public.food_members USING btree (status);


--
-- Name: food_tokens_date_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX food_tokens_date_idx ON public.food_tokens USING btree (date);


--
-- Name: food_tokens_date_session_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX food_tokens_date_session_idx ON public.food_tokens USING btree (date, session);


--
-- Name: food_tokens_date_student_id_session_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX food_tokens_date_student_id_session_key ON public.food_tokens USING btree (date, student_id, session);


--
-- Name: food_tokens_issued_at_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX food_tokens_issued_at_idx ON public.food_tokens USING btree (issued_at);


--
-- Name: food_tokens_student_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX food_tokens_student_id_idx ON public.food_tokens USING btree (student_id);


--
-- Name: food_tokens_token_number_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX food_tokens_token_number_key ON public.food_tokens USING btree (token_number);


--
-- Name: mentor_email_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX mentor_email_key ON public.mentor USING btree (email);


--
-- Name: mentor_user_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX mentor_user_id_key ON public.mentor USING btree (user_id);


--
-- Name: student_mentor_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX student_mentor_id_idx ON public.student USING btree (mentor_id);


--
-- Name: student_reg_no_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX student_reg_no_key ON public.student USING btree (reg_no);


--
-- Name: student_user_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX student_user_id_key ON public.student USING btree (user_id);


--
-- Name: unique_student_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX unique_student_date ON public.attendance USING btree (student_id, date);


--
-- Name: users_email_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email);


--
-- Name: attendance attendance_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: daily_food_eligibilities daily_food_eligibilities_date_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.daily_food_eligibilities
    ADD CONSTRAINT daily_food_eligibilities_date_fkey FOREIGN KEY (date) REFERENCES public.daily_food_lists(date) ON DELETE CASCADE;


--
-- Name: daily_food_eligibilities daily_food_eligibilities_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.daily_food_eligibilities
    ADD CONSTRAINT daily_food_eligibilities_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.food_members(id) ON DELETE CASCADE;


--
-- Name: daily_food_lists daily_food_lists_created_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.daily_food_lists
    ADD CONSTRAINT daily_food_lists_created_by_id_fkey FOREIGN KEY (created_by_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: food_tokens food_tokens_issued_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.food_tokens
    ADD CONSTRAINT food_tokens_issued_by_id_fkey FOREIGN KEY (issued_by_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: food_tokens food_tokens_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.food_tokens
    ADD CONSTRAINT food_tokens_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.food_members(id) ON DELETE CASCADE;


--
-- Name: internships internships_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.internships
    ADD CONSTRAINT internships_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(id) ON DELETE SET NULL;


--
-- Name: internships internships_stu_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.internships
    ADD CONSTRAINT internships_stu_id_fkey FOREIGN KEY (stu_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: mentor mentor_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.mentor
    ADD CONSTRAINT mentor_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: student student_clg_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.student
    ADD CONSTRAINT student_clg_id_fkey FOREIGN KEY (clg_id) REFERENCES public.colleges(id) ON DELETE SET NULL;


--
-- Name: student student_dept_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.student
    ADD CONSTRAINT student_dept_id_fkey FOREIGN KEY (dept_id) REFERENCES public.departments(id) ON DELETE SET NULL;


--
-- Name: student student_mentor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.student
    ADD CONSTRAINT student_mentor_id_fkey FOREIGN KEY (mentor_id) REFERENCES public.mentor(mid) ON DELETE SET NULL;


--
-- Name: student student_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.student
    ADD CONSTRAINT student_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict 2wgN1h9RfnwkRDgay6NLmmklzVefJ4HEsgVUE8XdUwrhDIDUFtjFPgOMsOpuUib

