import type { Metadata } from "next";
import AuthScreen from "../AuthScreen";

export const metadata:Metadata={title:"Create an account — Tracevia",description:"Create a Tracevia workspace for sanctions and public-record screening.",alternates:{canonical:"/register"}};

export default function RegisterPage(){return <AuthScreen key="register" mode="register"/>}
