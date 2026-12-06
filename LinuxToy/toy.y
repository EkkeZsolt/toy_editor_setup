%code requires {
#include "ast.h"
}

%{
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "ast.h"

int yylex(void);
void yyerror(const char *msg);
extern int yylineno;
extern FILE *yyin;
static Node *ast_root = NULL;
static int parse_errors = 0;
%}

%define parse.error verbose
%union {
    int num;
    float fnum;
    char *str;
    Node *node;
}

%token <num> NUMBER
%token <fnum> FLOAT
%token <str> IDENT STRING
%token I32 F32 STR OLD_INT IF ELSE WHILE PRINT READ
%token EQ NE LE GE AND OR
%type <node> stmt_list stmt if_stmt block expr

%left OR
%left AND
%left EQ NE
%left '<' '>' LE GE
%left '+' '-'
%left '*' '/' '%'
%right '!' UMINUS

%%
program : stmt_list { ast_root = $1; }
        ;

stmt_list : %empty             { $$ = NULL; }
          | stmt_list stmt     { $$ = append_stmt($1, $2); }
          | stmt_list error ';' { yyerrok; $$ = $1; }
          ;

stmt : I32 IDENT ';'                 { $$ = mk_decl(TYPE_I32, $2, NULL); }
     | I32 IDENT '=' expr ';'        { $$ = mk_decl(TYPE_I32, $2, $4); }
     | F32 IDENT ';'                 { $$ = mk_decl(TYPE_F32, $2, NULL); }
     | F32 IDENT '=' expr ';'        { $$ = mk_decl(TYPE_F32, $2, $4); }
     | STR IDENT ';'                 { $$ = mk_decl(TYPE_STR, $2, NULL); }
     | STR IDENT '=' expr ';'        { $$ = mk_decl(TYPE_STR, $2, $4); }
     | IDENT '=' expr ';'            { $$ = mk_assign($1, $3); }
     | PRINT expr ';'                { $$ = mk_print($2); }
     | READ IDENT ';'                { $$ = mk_read($2); }
     | if_stmt                       { $$ = $1; }
     | WHILE '(' expr ')' block      { $$ = mk_while($3, $5); }
     ;

if_stmt : IF '(' expr ')' block                    { $$ = mk_if($3, $5, NULL); }
        | IF '(' expr ')' block ELSE block         { $$ = mk_if($3, $5, $7); }
        | IF '(' expr ')' block ELSE if_stmt       { $$ = mk_if($3, $5, $7); }
        ;

block : '{' stmt_list '}' { $$ = $2; }
      ;

expr : NUMBER                 { $$ = mk_num($1); }
     | FLOAT                  { $$ = mk_float($1); }
     | STRING                 { $$ = mk_string($1); }
     | IDENT                  { $$ = mk_var($1); }
     | '(' expr ')'           { $$ = $2; }
     | expr '+' expr          { $$ = mk_binop(OP_ADD, $1, $3); }
     | expr '-' expr          { $$ = mk_binop(OP_SUB, $1, $3); }
     | expr '*' expr          { $$ = mk_binop(OP_MUL, $1, $3); }
     | expr '/' expr          { $$ = mk_binop(OP_DIV, $1, $3); }
     | expr '%' expr          { $$ = mk_binop(OP_MOD, $1, $3); }
     | expr '<' expr          { $$ = mk_binop(OP_LT, $1, $3); }
     | expr '>' expr          { $$ = mk_binop(OP_GT, $1, $3); }
     | expr LE expr           { $$ = mk_binop(OP_LE, $1, $3); }
     | expr GE expr           { $$ = mk_binop(OP_GE, $1, $3); }
     | expr EQ expr           { $$ = mk_binop(OP_EQ, $1, $3); }
     | expr NE expr           { $$ = mk_binop(OP_NE, $1, $3); }
     | expr AND expr          { $$ = mk_binop(OP_AND, $1, $3); }
     | expr OR expr           { $$ = mk_binop(OP_OR, $1, $3); }
     | '-' expr %prec UMINUS  { $$ = mk_unop(OP_NEG, $2); }
     | '!' expr               { $$ = mk_unop(OP_NOT, $2); }
     ;

%%

void yyerror(const char *msg)
{
    ++parse_errors;
    if (strstr(msg, "OLD_INT"))
        fprintf(stderr, "line %d: type 'int' is not supported; use 'i32'\n", yylineno);
    else
        fprintf(stderr, "line %d: %s\n", yylineno, msg);
}

int main(int argc, char **argv)
{
    int parse_status, errors, check_only = 0;
    const char *path;
    if (argc == 3 && strcmp(argv[1], "--check") == 0) {
        check_only = 1;
        path = argv[2];
    } else if (argc == 2) {
        path = argv[1];
    } else {
        fprintf(stderr, "Usage: %s [--check] program.toy\n", argv[0]);
        return EXIT_FAILURE;
    }
    yyin = fopen(path, "r");
    if (!yyin) { perror(path); return EXIT_FAILURE; }
    parse_status = yyparse();
    fclose(yyin);
    if (parse_status != 0 || parse_errors != 0) { free_tree(ast_root); return EXIT_FAILURE; }
    errors = check_program(ast_root);
    if (errors == 0 && !check_only) exec_program(ast_root);
    free_tree(ast_root);
    return errors == 0 ? EXIT_SUCCESS : EXIT_FAILURE;
}
