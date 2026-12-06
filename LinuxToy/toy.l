%{
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "toy.tab.h"

static char *lex_copy(const char *s, size_t n)
{
    char *p = (char *)malloc(n + 1);
    if (!p) { fputs("lexer: out of memory\n", stderr); exit(EXIT_FAILURE); }
    memcpy(p, s, n);
    p[n] = '\0';
    return p;
}
%}

%option noyywrap yylineno noinput nounput
DIGIT       [0-9]
EXP         [eE][+-]?{DIGIT}+
ID          [A-Za-z_][A-Za-z0-9_]*
FLOATNUM    (({DIGIT}+\.{DIGIT}*|\.{DIGIT}+){EXP}?|{DIGIT}+{EXP})
STRINGLIT   \"([^\\\"\n]|\\.)*\"

%%
[ \t\r\n]+                  ;
"//"[^\n]*                  ;
"i32"                       { return I32; }
"int"                       { return OLD_INT; } /* reserved only for a helpful error */
"f32"                       { return F32; }
"str"                       { return STR; }
"if"                        { return IF; }
"else"                      { return ELSE; }
"while"                     { return WHILE; }
"print"                     { return PRINT; }
"read"                      { return READ; }
"=="                        { return EQ; }
"!="                        { return NE; }
"<="                        { return LE; }
">="                        { return GE; }
"&&"                        { return AND; }
"||"                        { return OR; }
{FLOATNUM}                  { yylval.fnum = strtof(yytext, NULL); return FLOAT; }
{DIGIT}+                    { yylval.num = (int)strtol(yytext, NULL, 10); return NUMBER; }
{STRINGLIT}                 { yylval.str = lex_copy(yytext, (size_t)yyleng); return STRING; }
{ID}                        { yylval.str = lex_copy(yytext, (size_t)yyleng); return IDENT; }
.                           { return (unsigned char)yytext[0]; }
%%
